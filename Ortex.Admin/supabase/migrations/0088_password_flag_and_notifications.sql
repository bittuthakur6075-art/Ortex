-- 0088_password_flag_and_notifications.sql
--
-- 1. FORCED PASSWORD CHANGE. A password an Admin sets for someone (a new login,
--    or a reset) is known to the Admin and was emailed in clear. The person must
--    pick their own before using anything. `profiles.must_change_password` is set
--    by the two user functions (service role) and cleared only by
--    password_changed(), which the console and the phone call after the person's
--    own successful password change. A direct UPDATE of the column by anyone but
--    the service role is ignored, so it cannot be cleared (or set) from a client.
--    The check is a gate in the apps, not a database lock: the RPC cannot see the
--    auth password change itself.
--
-- 2. NOTIFICATIONS LOG. `notifications` is the console's log of invoice and
--    quotation emails it sent (services/notify.js). Any active staff login could
--    insert, edit and delete every row. Now: staff may add and read rows (adding
--    needs the returned row), only admins may edit or delete them.

-- ---- 1. password flag ---------------------------------------------------------

alter table public.profiles
  add column if not exists must_change_password boolean not null default false;

create or replace function public.profiles_guard_password_flag()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
       and coalesce(current_setting('ortex.pw_flag', true), '') <> 'on' then
      new.must_change_password := false;
    end if;
  elsif new.must_change_password is distinct from old.must_change_password then
    if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
       and coalesce(current_setting('ortex.pw_flag', true), '') <> 'on' then
      new.must_change_password := old.must_change_password;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists aa_profiles_password_flag on public.profiles;
create trigger aa_profiles_password_flag
  before insert or update on public.profiles
  for each row execute function public.profiles_guard_password_flag();

-- Called by the signed-in person right after THEIR OWN password change.
create or replace function public.password_changed()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return;
  end if;
  perform set_config('ortex.pw_flag', 'on', true);
  update public.profiles set must_change_password = false
   where id = auth.uid() and must_change_password;
end $$;

revoke all on function public.password_changed() from public, anon;
grant execute on function public.password_changed() to authenticated;

-- ---- 2. notifications log -------------------------------------------------------

drop policy if exists staff_notifications on public.notifications;
drop policy if exists notifications_staff_select on public.notifications;
drop policy if exists notifications_staff_insert on public.notifications;
drop policy if exists notifications_admin_write on public.notifications;
drop policy if exists notifications_admin_delete on public.notifications;

create policy notifications_staff_select on public.notifications
  for select to authenticated using (public.is_active_staff());
create policy notifications_staff_insert on public.notifications
  for insert to authenticated with check (public.is_active_staff());
create policy notifications_admin_write on public.notifications
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy notifications_admin_delete on public.notifications
  for delete to authenticated using (public.is_admin());
