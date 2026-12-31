-- 0099: who added a user, and who changed what they can reach.
--
-- profiles was never in audit_log, and the two edge functions that create and
-- manage logins write with the service role, which has no auth.uid(): the row
-- said nobody did it.
--
--   1. acting_user(): the person behind a write. auth.uid(), else the
--      `x-ortex-actor` request header, believed ONLY from the service role (the
--      functions set it after checking the caller). A browser sending the header
--      is ignored.
--   2. stamp_row_meta() (0083) uses it, so updated_by names that person too.
--   3. profiles_audit logs the fields that decide who someone is and what they
--      reach. A new photo, phone or quotation default is not logged. Admins read
--      it: audit_can_read() falls through to is_admin() for this table.
--
-- Auth itself inserts and deletes the profile, on its own connection with no
-- header, so admin-create-user and admin-manage-user name the actor on those two
-- entries straight afterwards (nameUserLog in _shared/auth.ts).
--
-- Not retroactive: accounts made before this stay "Not recorded".

create or replace function public.acting_user()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare
  v_actor text;
begin
  if auth.uid() is not null or coalesce(auth.role(), '') <> 'service_role' then
    return auth.uid();
  end if;
  v_actor := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-ortex-actor';
  if v_actor ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    return v_actor::uuid;
  end if;
  return null;
end $$;
revoke all on function public.acting_user() from public, anon, authenticated;

-- 0083's body; only v_uid changed.
create or replace function public.stamp_row_meta()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_now  timestamptz := now();
  v_uid  uuid := public.acting_user();
  -- A signed-in or anonymous API caller. Everything else (service role,
  -- pg_cron, a migration run as postgres) has no user of its own.
  v_user boolean := coalesce(auth.role(), '') in ('authenticated', 'anon');
begin
  if tg_op = 'INSERT' then
    if v_user then
      new.created_at := v_now;
      new.created_by := v_uid;
      new.updated_by := v_uid;
    else
      new.created_at := coalesce(new.created_at, v_now);
      new.created_by := coalesce(new.created_by, v_uid);
      new.updated_by := coalesce(new.updated_by, new.created_by);
    end if;
    new.updated_at := v_now;
  else
    new.updated_at := v_now;
    if v_user then
      new.created_at := old.created_at;
      new.created_by := old.created_by;
      new.updated_by := v_uid;
    else
      -- A trusted JWT-less caller may correct created_at: profiles.created_at
      -- is the joining date that attendance, leave accrual and payroll read
      -- (0034, 0036, 0040), and it is fixed by SQL or the service role.
      new.created_at := coalesce(new.created_at, old.created_at);
      if new.updated_by is not distinct from old.updated_by then
        new.updated_by := v_uid;
      end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.stamp_row_meta() from public, anon, authenticated;

create or replace function public.audit_profile()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  keep constant text[] := array['name', 'email', 'role', 'active', 'is_owner', 'modules', 'modules_hidden', 'companies'];
  o jsonb;
  n jsonb;
  d jsonb;
  k text;
begin
  if tg_op <> 'INSERT' then
    select jsonb_object_agg(key, value) into o from jsonb_each(to_jsonb(old)) where key = any (keep);
  end if;
  if tg_op <> 'DELETE' then
    select jsonb_object_agg(key, value) into n from jsonb_each(to_jsonb(new)) where key = any (keep);
  end if;
  if tg_op = 'UPDATE' then
    -- Which fields moved is audit_diff's; the values are put back whole, because
    -- it drops anything over 500 characters and a long module list is the point.
    d := public.audit_diff(o, n);
    for k in select jsonb_object_keys(d) loop
      d := jsonb_set(d, array[k], jsonb_build_object('from', o -> k, 'to', n -> k));
    end loop;
    if d = '{}'::jsonb then return null; end if;
  else
    d := coalesce(n, o);
  end if;
  insert into public.audit_log (table_name, row_id, action, actor, changes, label)
  values ('profiles', (case when tg_op = 'DELETE' then old.id else new.id end), lower(tg_op), public.acting_user(), d,
          coalesce(nullif(trim(coalesce(n, o) ->> 'name'), ''), coalesce(n, o) ->> 'email'));
  return null;
end $$;
revoke all on function public.audit_profile() from public, anon, authenticated;

drop trigger if exists profiles_audit on public.profiles;
create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function public.audit_profile();
