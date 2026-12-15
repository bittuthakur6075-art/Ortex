-- 0096: Orty's daily team update says "N Alisha calls", not "N Anu calls".
--
-- Visitors meet the website voice assistant as Alisha (owner, 2026-10-17) and the
-- staff assistant is Orty; "Anu" stays only in code and in the stored lead source
-- (v_voice below), which RLS and push-notify match on. This is the 0076 definition
-- (checked equal to production on 2026-12-15) with that one line changed. Both
-- clients' parseTeamUpdate accept either word, so older posts still draw as cards.

create or replace function public.anu_daily_update(p_team text, p_day date,
  p_invoices boolean default true, p_payments boolean default true,
  p_enquiries boolean default true, p_quotations boolean default true, p_approvals boolean default true,
  p_companies text[] default null)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_tz text := public.anu_tz();
  v_yday date := p_day - 1;
  v_now timestamptz := now();
  v_lines text[] := '{}';
  v_block text[];
  v_list text[];
  v_co record;
  v_ncos int;
  n1 int; n2 int; n3 int;
  m1 numeric; m2 numeric;
  v_voice constant text := 'Voice assistant (Anu)';
  v_holiday record;
begin
  if public.attendance_is_off_day(p_day) then return null; end if;
  v_lines := v_lines || ('Good morning, ' || (select title from public.anu_teams() where key = p_team)
    || '. Your update for ' || to_char(p_day, 'FMDay, FMDD FMMonth') || '.');

  select count(*) into v_ncos from public.companies
   where case when p_companies is null then active else id = any (p_companies) end;

  for v_co in
    select id, name from public.companies
     where case when p_companies is null then active else id = any (p_companies) end
     order by sort, id
  loop
    v_block := '{}';

    if p_team in ('sales', 'management') and p_enquiries then
      select count(*) filter (where coalesce(doc ->> 'source', '') <> v_voice and public.anu_day(created_at) = v_yday),
             count(distinct coalesce(doc #>> '{call,id}', id::text)) filter (where doc ->> 'source' = v_voice and public.anu_day(created_at) = v_yday),
             count(*) filter (where coalesce(doc ->> 'source', '') <> v_voice and coalesce(doc ->> 'status', 'new') = 'new')
        into n1, n2, n3
        from public.enquiries
       where company_id = v_co.id;
      v_block := v_block || ('Leads yesterday: ' || n1 || ' website ' || case when n1 = 1 then 'enquiry' else 'enquiries' end
        || ', ' || n2 || ' Alisha ' || case when n2 = 1 then 'call' else 'calls' end || '.');
      if n3 > 0 then
        select count(*) into n1 from public.enquiries
         where company_id = v_co.id
           and coalesce(doc ->> 'source', '') <> v_voice and coalesce(doc ->> 'status', 'new') = 'new' and created_at < v_now - interval '2 days';
        v_block := v_block || ('Still new, not contacted: ' || n3 || case when n1 > 0 then ' (' || n1 || ' waiting over 2 days)' else '' end || '.');
      end if;
    end if;

    if p_team in ('sales', 'management') and p_quotations then
      select count(*), coalesce(sum(public.safe_num(doc #>> '{totals,grandTotal}')), 0) into n1, m1
        from public.quotations
       where company_id = v_co.id
         and coalesce(doc ->> 'status', 'draft') <> 'draft' and public.anu_day(coalesce(public.anu_ts(doc -> 'issueDate'), created_at)) = v_yday;
      select count(*), coalesce(sum(public.safe_num(doc #>> '{totals,grandTotal}')), 0) into n2, m2
        from public.quotations
       where company_id = v_co.id
         and doc ->> 'status' in ('accepted', 'invoiced') and public.anu_day(updated_at) = v_yday;
      v_block := v_block || ('Quotations yesterday: ' || n1 || ' sent (' || public.anu_money(m1) || '), '
        || n2 || ' won (' || public.anu_money(m2) || ').');

      select array_agg(line order by until) into v_list from (
        select coalesce(doc ->> 'number', 'Quotation') || ', ' || public.anu_party(doc -> 'customer') || ', '
               || public.anu_money(public.safe_num(doc #>> '{totals,grandTotal}')) || ', valid till '
               || to_char(public.anu_ts(doc -> 'validUntil') at time zone v_tz, 'FMDD FMMon') as line,
               public.anu_ts(doc -> 'validUntil') as until
          from public.quotations
         where company_id = v_co.id
           and doc ->> 'status' = 'sent'
           and public.anu_ts(doc -> 'validUntil') between v_now and v_now + interval '3 days'
         order by 2 limit 5) x;
      if v_list is not null then
        v_block := v_block || ('Expiring in 3 days, follow up:' || E'\n- ' || array_to_string(v_list, E'\n- '));
      end if;

      select count(*), coalesce(sum(public.safe_num(doc #>> '{totals,grandTotal}')), 0) into n1, m1
        from public.quotations where company_id = v_co.id and doc ->> 'status' = 'sent';
      v_block := v_block || ('Open pipeline: ' || n1 || ' sent ' || case when n1 = 1 then 'quotation' else 'quotations' end
        || ' worth ' || public.anu_money(m1) || '.');
    end if;

    if p_team in ('accounts', 'management') and p_invoices then
      with inv as (
        select i.id, i.doc,
               coalesce(public.safe_num(i.doc #>> '{totals,grandTotal}'), 0)
                 - coalesce((select sum(public.safe_num(p.doc ->> 'amount')) from public.payments p
                              where p.doc ->> 'invoiceId' = i.id::text and p.doc ->> 'type' = 'inflow'), 0) as balance,
               public.anu_ts(i.doc -> 'dueDate') as due
          from public.invoices i
         where i.company_id = v_co.id
           and coalesce(i.doc ->> 'status', '') not in ('paid', 'cancelled', 'draft')
      )
      select count(*) filter (where balance > 0.5 and due < v_now),
             coalesce(sum(balance) filter (where balance > 0.5 and due < v_now), 0),
             count(*) filter (where balance > 0.5 and due between v_now and v_now + interval '3 days'),
             coalesce(sum(balance) filter (where balance > 0.5 and due between v_now and v_now + interval '3 days'), 0)
        into n1, m1, n2, m2
        from inv;
      v_block := v_block || ('Overdue invoices: ' || n1 || ' (' || public.anu_money(m1) || ').'
        || case when n2 > 0 then ' Due in the next 3 days: ' || n2 || ' (' || public.anu_money(m2) || ').' else '' end);

      select array_agg(line) into v_list from (
        select coalesce(i.doc ->> 'number', 'Invoice') || ', ' || public.anu_party(i.doc -> 'customer') || ', '
               || public.anu_money(bal) || ', ' || (p_day - public.anu_day(public.anu_ts(i.doc -> 'dueDate'))) || ' days late' as line
          from (
            select i.*, coalesce(public.safe_num(i.doc #>> '{totals,grandTotal}'), 0)
                   - coalesce((select sum(public.safe_num(p.doc ->> 'amount')) from public.payments p
                                where p.doc ->> 'invoiceId' = i.id::text and p.doc ->> 'type' = 'inflow'), 0) as bal
              from public.invoices i
             where i.company_id = v_co.id
               and coalesce(i.doc ->> 'status', '') not in ('paid', 'cancelled', 'draft')
               and public.anu_ts(i.doc -> 'dueDate') < v_now
          ) i
         where bal > 0.5
         order by bal desc limit 3) x;
      if v_list is not null then
        v_block := v_block || ('Biggest overdue:' || E'\n- ' || array_to_string(v_list, E'\n- '));
      end if;
    end if;

    if p_team in ('accounts', 'management') and p_payments then
      select count(*), coalesce(sum(public.safe_num(doc ->> 'amount')), 0) into n1, m1
        from public.payments
       where company_id = v_co.id
         and doc ->> 'type' = 'inflow' and public.anu_day(coalesce(public.anu_ts(doc -> 'date'), created_at)) = v_yday;
      v_block := v_block || ('Payments received yesterday: ' || n1 || ' (' || public.anu_money(m1) || ').');
    end if;

    if cardinality(v_block) > 0 then
      if v_ncos > 1 then
        v_lines := v_lines || (v_co.name || E':\n' || array_to_string(v_block, E'\n'));
      else
        v_lines := v_lines || v_block;
      end if;
    end if;
  end loop;

  if p_team in ('accounts', 'management') and p_approvals then
    select count(*) into n1 from public.leave_requests where status = 'pending';
    select count(*) into n2 from public.regularisations where status = 'pending';
    if n1 + n2 > 0 then
      v_lines := v_lines || ('Waiting for approval: ' || n1 || ' leave ' || case when n1 = 1 then 'request' else 'requests' end
        || ', ' || n2 || ' attendance ' || case when n2 = 1 then 'correction' else 'corrections' end || '.');
    end if;
  end if;

  if p_team in ('staff', 'management', 'accounts') then
    -- 0065: one verdict per day, the override's when there is one, so a day
    -- overridden from P to A is no longer counted present AND absent. Work on a
    -- weekly off or a holiday counts as present, never as absent.
    select count(*) filter (where coalesce(d.override_status, d.status) in ('P', 'HD', 'OD')
                               or (d.override_status is null and 'worked_off_day' = any (d.flags))),
           count(*) filter (where coalesce(d.override_status, d.status) = 'A'
                               and not (d.override_status is null and 'worked_off_day' = any (d.flags))),
           count(*) filter (where d.late)
      into n1, n2, n3
      from public.attendance_days d
     where d.day = v_yday
       and d.user_id in (select public.anu_team_people(case when p_team = 'staff' then 'staff' else 'everyone' end));
    if n1 + n2 > 0 then
      v_lines := v_lines || ('Attendance yesterday' || case when p_team = 'staff' then '' else ' (whole company)' end || ': '
        || n1 || ' present, ' || n2 || ' absent, ' || n3 || ' late.');
    end if;
  end if;

  select h.day, h.name into v_holiday from public.holidays h
   where h.active and h.kind <> 'optional' and h.day > p_day and h.day <= p_day + 14
   order by h.day limit 1;
  if found then
    v_lines := v_lines || ('Coming up: ' || v_holiday.name || ' holiday on ' || to_char(v_holiday.day, 'FMDay, FMDD FMMonth') || '.');
  end if;

  return array_to_string(v_lines, E'\n');
end;
$$;

