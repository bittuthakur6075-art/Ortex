-- 0098: five pay and leave rules, decided 2026-12-31 (console audit).
--
--   1. Half-day leave. Unpaid half + the other half worked is HD (it was P, a full
--      day's pay). A daily wage is paid only for the half worked, whatever the leave.
--      Someone always present keeps the half they are due to work.
--   2. "Always present" is remembered by the days it was on (auto_present_spans), so
--      switching it off no longer turns the unlocked month into absences. Switched on
--      and off on the same day leaves no trace.
--   3. A day before the joining date or after the last working day has no row, unless
--      they punched. Its Sundays and holidays used to hide absences in that month.
--   4. A joiner gets casual and sick leave the day their login becomes active, for the
--      months left in the year (floor to a half day), not on 1 January. The plan
--      (docs/pm/ATTENDANCE_LEAVE_PLAN.md) always said pro-rated for joiners.
--   5. A holiday added inside approved leave gives the day back, and takes it again if
--      the holiday is removed.
--
-- Months locked for payroll are never touched.

-- ---- always present, by the days it was on -----------------------------------------------

create table if not exists public.auto_present_spans (
  user_id uuid not null references auth.users (id) on delete cascade,
  from_day date not null,
  to_day date,
  set_on date not null,
  primary key (user_id, from_day)
);
alter table public.auto_present_spans enable row level security;
drop policy if exists auto_present_spans_read on public.auto_present_spans;
create policy auto_present_spans_read on public.auto_present_spans for select to authenticated
  using (public.has_module_access('attendance-register'));
revoke insert, update, delete, truncate on public.auto_present_spans from anon, authenticated;

create or replace function public.auto_present_track()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone coalesce(new.doc ->> 'timezone', 'Asia/Kolkata'))::date;
  was jsonb := coalesce(old.doc -> 'autoPresent', '[]'::jsonb);
  is_on jsonb := coalesce(new.doc -> 'autoPresent', '[]'::jsonb);
begin
  if was = is_on then
    return null;
  end if;
  -- Off: a tick made today was a slip and goes; an older one ends yesterday.
  delete from public.auto_present_spans s
   where s.to_day is null and s.set_on = today and not is_on @> to_jsonb(s.user_id::text);
  update public.auto_present_spans s set to_day = today - 1
   where s.to_day is null and not is_on @> to_jsonb(s.user_id::text);
  -- On: every unlocked day the first time, as before; from today when it was on
  -- before, so the days between keep what they were.
  insert into public.auto_present_spans (user_id, from_day, set_on)
  select p.id, case when exists (select 1 from public.auto_present_spans s where s.user_id = p.id) then today else '-infinity'::date end, today
    from public.profiles p
   where is_on @> to_jsonb(p.id::text)
     and not exists (select 1 from public.auto_present_spans s where s.user_id = p.id and s.to_day is null)
  on conflict (user_id, from_day) do update set to_day = null, set_on = excluded.set_on;
  return null;
end $$;
revoke all on function public.auto_present_track() from public, anon, authenticated;
drop trigger if exists auto_present_track on public.attendance_settings;
create trigger auto_present_track after update of doc on public.attendance_settings
  for each row execute function public.auto_present_track();

insert into public.auto_present_spans (user_id, from_day, set_on)
select p.id, '-infinity', current_date - 1
  from public.attendance_settings s join public.profiles p on coalesce(s.doc -> 'autoPresent', '[]'::jsonb) @> to_jsonb(p.id::text)
 where s.id
on conflict do nothing;

-- ---- the day (0068, with the lines marked 0098) ------------------------------------------

create or replace function public.attendance_recompute_day(p_user uuid, p_day date)
returns void language plpgsql security definer set search_path = public as $$
declare
  cfg jsonb;
  tz text;
  today date;
  prof record;
  emp record;
  is_holiday boolean;
  is_off boolean;
  saturday_half boolean;
  shift_start timestamptz;
  shift_end timestamptz;
  shift_min numeric;
  grace int;
  half_below numeric;
  absent_below numeric;
  p record;
  lv record;
  leave_frac numeric := 0;
  leave_code text;
  leave_paid boolean := true;
  open_at timestamptz;
  worked numeric := 0;
  v_first timestamptz;
  v_last timestamptz;
  any_punch boolean := false;
  all_field boolean := true;
  v_status text;
  v_late boolean := false;
  v_late_min int := 0;
  v_flags text[] := '{}';
  v_open_past boolean := false;
  v_count_from timestamptz;
  auto_present boolean;
  v_ot int := 0;
  v_ot_basis text := 'shift';
begin
  if public.attendance_month_locked(p_day) then
    return;
  end if;

  select doc into cfg from public.attendance_settings where id;
  tz := coalesce(cfg ->> 'timezone', 'Asia/Kolkata');
  today := (now() at time zone tz)::date;
  if p_day > today then
    delete from public.attendance_days where user_id = p_user and day = p_day;
    delete from public.attendance_overtime where user_id = p_user and day = p_day;
    return;
  end if;

  select id, active, created_at into prof from public.profiles where id = p_user;
  if not found then
    delete from public.attendance_overtime where user_id = p_user and day = p_day;
    return;
  end if;

  is_holiday := exists (select 1 from public.holidays h where h.day = p_day and h.active and h.kind <> 'optional');
  is_off := coalesce((cfg -> 'weeklyOff') @> to_jsonb(extract(dow from p_day)::int), extract(dow from p_day) = 0);
  saturday_half := extract(dow from p_day) = 6 and coalesce(cfg ->> 'saturday', 'full') = 'half';

  -- Approved leave covering this day. An off day counts only if the request
  -- was counted with the sandwich rule.
  select r.type_code, r.from_day, r.to_day, r.from_half, r.to_half, r.sandwich, t.paid
    into lv
    from public.leave_requests r join public.leave_types t on t.code = r.type_code
   where r.user_id = p_user and r.status = 'approved' and p_day between r.from_day and r.to_day
   order by r.created_at desc limit 1;
  if found and (not (is_holiday or is_off) or (lv.sandwich and p_day > lv.from_day and p_day < lv.to_day)) then
    leave_code := lv.type_code;
    leave_paid := lv.paid;
    leave_frac := 1
      - case when p_day = lv.from_day and lv.from_half = 'second' then 0.5 else 0 end
      - case when p_day = lv.to_day and lv.to_half = 'first' then 0.5 else 0 end;
  end if;

  shift_start := public.attendance_at(p_day, cfg -> 'shift' ->> 'start', tz);
  shift_end := public.attendance_at(p_day, cfg -> 'shift' ->> 'end', tz);
  if shift_end <= shift_start then
    shift_end := shift_end + interval '1 day';
  end if;
  shift_min := extract(epoch from (shift_end - shift_start)) / 60;
  if saturday_half then
    shift_min := shift_min / 2;
    shift_end := shift_start + make_interval(mins => shift_min::int);
  end if;
  grace := coalesce((cfg ->> 'graceMin')::int, 15);
  half_below := coalesce((cfg ->> 'halfDayBelowMin')::numeric, 270)
    * case when saturday_half then 0.5 else 1 end * case when leave_frac = 0.5 then 0.5 else 1 end;
  absent_below := coalesce((cfg ->> 'absentBelowMin')::numeric, 120)
    * case when saturday_half then 0.5 else 1 end * case when leave_frac = 0.5 then 0.5 else 1 end;

  -- 0056: the earliest instant that counts. Null on a day with no shift to be
  -- early for, which leaves those hours whole.
  v_count_from := case when is_holiday or is_off then null else shift_start end;

  -- 0056: present without punching. Never on a holiday or a weekly off, which
  -- stay H and WO for everyone, and never over an approved leave.
  -- 0098: by the days the switch was on, not by where it stands now; and the half
  -- of a half-day leave they are due to work counts as worked.
  auto_present := exists (select 1 from public.auto_present_spans s
                           where s.user_id = p_user and p_day >= s.from_day and (s.to_day is null or p_day <= s.to_day))
                  and not is_holiday and not is_off and leave_frac < 1;
  select e.doj, e.exit_date into emp from public.employees e where e.user_id = p_user;

  for p in
    select kind, at, mode from public.attendance_punches
     where user_id = p_user and day = p_day and review <> 'rejected'
     order by at
  loop
    any_punch := true;
    if p.mode <> 'field' then all_field := false; end if;
    if p.kind = 'in' then
      -- The punch keeps its own time in v_first (and on the row); only the
      -- clock that pays starts later (0056).
      if open_at is null then
        open_at := case when v_count_from is not null and p.at < v_count_from then v_count_from else p.at end;
      end if;
      if v_first is null then v_first := p.at; end if;
    elsif open_at is not null then
      worked := worked + greatest(0, extract(epoch from (p.at - open_at)) / 60);
      open_at := null;
      v_last := p.at;
    end if;
  end loop;

  -- 0056: there is NO auto clock-out. While it is still their own day an open
  -- in keeps counting to now, however late it runs. Midnight IST is the only
  -- thing that closes a day, and it closes it as an absence with no check-out.
  if open_at is not null then
    if p_day < today then
      v_open_past := true;
    else
      worked := worked + greatest(0, extract(epoch from (now() - open_at)) / 60);
    end if;
  end if;

  if not any_punch then
    if leave_frac = 1 then
      -- On leave the whole day: counts as leave, today included.
      v_status := case when leave_paid then 'L' else 'LOP' end;
    elsif leave_frac = 0.5 and auto_present then
      v_status := case when leave_paid then 'P' else 'HD' end;
      worked := shift_min / 2;
      v_flags := v_flags || array['half_leave', 'auto_present'];
    elsif leave_frac = 0.5 and p_day < today then
      -- Half a day of leave and no work: half the day is paid (paid leave),
      -- the other half missed.
      v_status := case when leave_paid then 'HD' else 'A' end;
      v_flags := array_append(v_flags, 'half_leave');
    elsif p_day < (prof.created_at at time zone tz)::date or (prof.active is not true and p_day >= today)
          -- 0098: nor before their joining date or after their last working day, so a
          -- Sunday or a holiday there is not a day to pay.
          or p_day < emp.doj or p_day > emp.exit_date then
      -- Checked before auto-present, so nobody is marked present before their
      -- start date or after they are switched off. 0065: switching someone off
      -- clears only today and later; the days they were employed keep counting.
      delete from public.attendance_days where user_id = p_user and day = p_day and override_status is null;
      delete from public.attendance_overtime where user_id = p_user and day = p_day;
      return;
    elsif auto_present then
      -- 0056: present by standing instruction, with the shift's own minutes.
      -- The flag says the figure was not punched.
      v_status := 'P';
      worked := shift_min;
      v_flags := array_append(v_flags, 'auto_present');
    elsif p_day >= today then
      delete from public.attendance_days where user_id = p_user and day = p_day and override_status is null;
      delete from public.attendance_overtime where user_id = p_user and day = p_day;
      return;
    else
      v_status := case when is_holiday then 'H' when is_off then 'WO' else 'A' end;
    end if;
  else
    if v_first is not null and v_first > shift_start + make_interval(mins => grace)
       and not is_holiday and not is_off and leave_frac = 0 then
      v_late := true;
      v_late_min := ceil(extract(epoch from (v_first - shift_start)) / 60)::int;
    end if;
    if is_holiday or is_off then
      v_flags := array_append(v_flags, 'worked_off_day');
    end if;
    if leave_frac = 1 then
      v_flags := array_append(v_flags, 'worked_on_leave');
    elsif leave_frac = 0.5 then
      v_flags := array_append(v_flags, 'half_leave');
    end if;
    if v_open_past then
      -- 0056: checked in and never checked out. The check-in stays on the row as
      -- first_in, last_out stays null, and the day is an ABSENCE rather than the
      -- softer MP: nothing about it was verified, and an unclosed day used to sit
      -- in the register looking like a clerical gap instead of a day to fix.
      v_status := 'A';
      v_flags := array_append(v_flags, 'no_checkout');
    elsif worked < absent_below and p_day < today then
      v_status := case when leave_frac = 0.5 and leave_paid then 'HD' else 'A' end;
      v_flags := array_append(v_flags, 'short_hours');
    elsif worked < half_below and p_day < today then
      v_status := case when leave_frac = 0.5 and leave_paid then 'P' else 'HD' end;
    else
      v_status := case when all_field then 'OD' else 'P' end;
      -- 0098: half a day of UNPAID leave and the other half worked is half a day's pay,
      -- unless they stayed long enough for a full day (half_below is halved above).
      if leave_frac = 0.5 and not leave_paid and p_day < today and worked < half_below * 2 then
        v_status := 'HD';
      end if;
    end if;
    -- 0056: someone marked present by standing instruction does not fall to an
    -- absence, a half day or a missed punch because of what they did or did not
    -- scan. Their real punch times are kept and shown; only the verdict, and a
    -- worked total that would otherwise short their pay, are lifted.
    if auto_present and v_status in ('A', 'HD', 'MP') then
      v_status := case when leave_frac = 0.5 and not leave_paid then 'HD' else 'P' end;
      v_flags := array_append(v_flags, 'auto_present');
      worked := greatest(worked, shift_min * (1 - leave_frac));
    end if;
    -- 0068: a late mark only on a day worked and counted, never on one
    -- autoPresent lifted (its flag is added only by the lift above).
    if v_status not in ('P', 'OD', 'HD') or 'auto_present' = any (v_flags) then
      v_late := false;
      v_late_min := 0;
    end if;
  end if;

  -- 0056: overtime. Past the shift on a working day, every minute on a day
  -- off. An auto-present day has nothing measured, so it earns none.
  if auto_present or not any_punch then
    v_ot := 0;
  elsif is_holiday or is_off then
    v_ot := round(worked)::int;
    v_ot_basis := 'off_day';
  else
    v_ot := greatest(0, round(worked - shift_min))::int;
  end if;
  if v_ot > 0 then
    insert into public.attendance_overtime (user_id, day, minutes, basis, computed_at)
    values (p_user, p_day, v_ot, v_ot_basis, now())
    on conflict (user_id, day) do update
      set minutes = excluded.minutes, basis = excluded.basis, computed_at = excluded.computed_at;
  else
    delete from public.attendance_overtime where user_id = p_user and day = p_day;
  end if;

  insert into public.attendance_days as d (user_id, day, status, first_in, last_out, worked_min, late, late_min, flags,
                                            leave_type, leave_fraction, computed_at)
  values (p_user, p_day, v_status, v_first, v_last, round(worked)::int, v_late, v_late_min, v_flags,
          leave_code, leave_frac, now())
  on conflict (user_id, day) do update
    set status = excluded.status, first_in = excluded.first_in, last_out = excluded.last_out,
        worked_min = excluded.worked_min, late = excluded.late, late_min = excluded.late_min,
        flags = excluded.flags, leave_type = excluded.leave_type, leave_fraction = excluded.leave_fraction,
        computed_at = excluded.computed_at;
end $$;

-- ---- days worked, for a daily wage (0077) -------------------------------------------------

create or replace function public.payroll_days_worked(p_month date)
returns table (user_id uuid, day date, status text)
language plpgsql stable security definer set search_path = public as $$
declare
  m date := date_trunc('month', p_month)::date;
  cfg jsonb;
  full_from numeric;
begin
  if not public.is_payroll() then
    raise exception 'Only payroll can read days worked.';
  end if;
  select doc into cfg from public.attendance_settings where id;
  full_from := coalesce((cfg ->> 'halfDayBelowMin')::numeric, 270);
  return query
  select a.user_id, a.day,
         -- 0098: half a day on leave is not worked. P there means half worked and half
         -- on paid leave, unless they stayed long enough for a full day.
         case when a.override_status is null and a.leave_fraction = 0.5 and a.status in ('P', 'OD')
               and ('auto_present' = any (a.flags)
                    or a.worked_min < full_from * case when extract(dow from a.day) = 6 and coalesce(cfg ->> 'saturday', 'full') = 'half' then 0.5 else 1 end)
              then 'HD' else coalesce(a.override_status, a.status) end
    from public.attendance_days a left join public.leave_types t on t.code = a.leave_type
   where a.day >= m and a.day < (m + interval '1 month')::date
     and coalesce(a.override_status, a.status) in ('P', 'OD', 'HD')
     -- HD on half a day of PAID leave is the leave itself: nothing was worked.
     and not (a.override_status is null and a.leave_fraction = 0.5 and a.status = 'HD' and coalesce(t.paid, false))
   order by a.user_id, a.day;
end $$;
revoke all on function public.payroll_days_worked(date) from public, anon;
grant execute on function public.payroll_days_worked(date) to authenticated;

-- ---- joining and leaving dates --------------------------------------------------------------

-- A date typed or corrected later recomputes the unlocked days it moves.
create or replace function public.employees_recompute_days()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  d date := (date_trunc('month', today) - interval '2 months')::date;
begin
  if tg_op = 'UPDATE' and new.doj is not distinct from old.doj and new.exit_date is not distinct from old.exit_date then
    return null;
  end if;
  while d <= today loop
    perform public.attendance_recompute_day(new.user_id, d);
    d := d + 1;
  end loop;
  return null;
end $$;
revoke all on function public.employees_recompute_days() from public, anon, authenticated;
drop trigger if exists employees_recompute_days on public.employees;
create trigger employees_recompute_days after insert or update of doj, exit_date on public.employees
  for each row execute function public.employees_recompute_days();

do $$
declare
  x record;
begin
  for x in select a.user_id, a.day from public.attendance_days a join public.employees e on e.user_id = a.user_id
            where a.day < e.doj or a.day > e.exit_date loop
    perform public.attendance_recompute_day(x.user_id, x.day);
  end loop;
end $$;

-- ---- a joiner's casual and sick leave ------------------------------------------------------

create or replace function public.leave_grant_joiner()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if new.active is not true or (tg_op = 'UPDATE' and old.active is true) then
    return null;
  end if;
  -- One grant a year (leave_ledger_period_once): back within the year adds nothing.
  insert into public.leave_ledger (user_id, type_code, delta, reason, period, note)
  select new.id, t.code, floor(t.annual * (13 - extract(month from today)) / 12 * 2) / 2,
         'grant', extract(year from today)::int::text, 'Joined: for the rest of ' || extract(year from today)::int
    from public.leave_types t
   where t.active and t.accrual = 'upfront' and floor(t.annual * (13 - extract(month from today)) / 12 * 2) > 0
  on conflict do nothing;
  return null;
end $$;
revoke all on function public.leave_grant_joiner() from public, anon, authenticated;
drop trigger if exists leave_grant_joiner on public.profiles;
create trigger leave_grant_joiner after insert or update of active on public.profiles
  for each row execute function public.leave_grant_joiner();

-- Anyone active who joined since the last grant.
select public.leave_grant_year(extract(year from (now() at time zone 'Asia/Kolkata'))::int);

-- ---- a holiday inside leave -------------------------------------------------------------------

-- A one-day leave on what became a holiday now costs nothing and stays approved.
alter table public.leave_requests drop constraint if exists leave_requests_days_check;
alter table public.leave_requests add constraint leave_requests_days_check check (days >= 0);

create or replace function public.leave_follow_holiday(p_day date)
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
  t record;
  cfg jsonb;
  is_off boolean := public.attendance_is_off_day(p_day);
  w numeric;
  v_full numeric;
  v_delta numeric;
begin
  select doc into cfg from public.attendance_settings where id;
  -- A weekly off was never leave, holiday or not.
  if public.attendance_month_locked(p_day)
     or coalesce((cfg -> 'weeklyOff') @> to_jsonb(extract(dow from p_day)::int), extract(dow from p_day) = 0) then
    return;
  end if;
  for r in select * from public.leave_requests q
            where q.status in ('pending', 'approved') and p_day between q.from_day and q.to_day
              and not (q.sandwich and p_day > q.from_day and p_day < q.to_day)
            order by q.user_id, q.id for update loop
    w := 1 - case when p_day = r.from_day and r.from_half = 'second' then 0.5 else 0 end
           - case when p_day = r.to_day and r.to_half = 'first' then 0.5 else 0 end;
    v_full := public.leave_days_between(r.from_day, r.to_day, r.from_half, r.to_half, r.sandwich);
    -- Only towards the true count, so nothing is given back or taken twice.
    v_delta := case when is_off and r.days > v_full then -least(w, r.days - v_full)
                    when not is_off and r.days < v_full then least(w, v_full - r.days) else 0 end;
    continue when v_delta = 0;
    update public.leave_requests set days = days + v_delta where id = r.id;
    select * into t from public.leave_types where code = r.type_code;
    if r.status = 'approved' and t.accrual <> 'none' then
      insert into public.leave_ledger (user_id, type_code, delta, reason, ref_id, note, by_user)
      values (r.user_id, r.type_code, -v_delta, case when v_delta < 0 then 'reversal' else 'taken' end, r.id,
              to_char(p_day, 'DD Mon') || case when v_delta < 0 then ' became a holiday' else ' is no longer a holiday' end, auth.uid());
    end if;
  end loop;
end $$;
revoke all on function public.leave_follow_holiday(date) from public, anon, authenticated;

create or replace function public.holidays_recompute()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone coalesce((select doc ->> 'timezone' from public.attendance_settings where id), 'Asia/Kolkata'))::date;
  v_old date;
  v_new date;
  d date;
begin
  if tg_op <> 'INSERT' then v_old := old.day; end if;
  if tg_op <> 'DELETE' then v_new := new.day; end if;
  if tg_op = 'UPDATE' then
    if old.day = new.day and old.active = new.active and old.kind = new.kind then
      return null;  -- a new name changes no day
    end if;
  end if;
  foreach d in array array[v_old, nullif(v_new, v_old)] loop
    continue when d is null;
    perform public.leave_follow_holiday(d);  -- 0098: a coming holiday too
    continue when d > today or public.attendance_month_locked(d);
    perform public.attendance_close_day_all(d);
  end loop;
  return null;
end $$;
revoke all on function public.holidays_recompute() from public, anon, authenticated;
