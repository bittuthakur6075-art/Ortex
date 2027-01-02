-- Migration 0101: two gaps from the security audit of 2027-01-02.
--
-- 1. The Call agent works for Ortex only, and each call keeps a brief quoting
--    Ortex's leads, enquiries and invoices. Its rows asked for the module but not
--    the company, so someone who does not work in Ortex could read them.
-- 2. An Admin could hand a new login a module the Super Admin has hidden from
--    that Admin, and read it through the new login.

drop policy if exists staff_telecaller_jobs on public.telecaller_jobs;
create policy staff_telecaller_jobs on public.telecaller_jobs
  for all to authenticated
  using ((select public.has_module_access('telecaller')) and (select public.has_company_access('ortex')))
  with check ((select public.has_module_access('telecaller')) and (select public.has_company_access('ortex')));

drop policy if exists staff_telecaller_calls_read on public.telecaller_calls;
create policy staff_telecaller_calls_read on public.telecaller_calls
  for select to authenticated
  using ((select public.has_module_access('telecaller')) and (select public.has_company_access('ortex')));

-- NULL when p_actor may create someone with this role and these modules (0086).
create or replace function public.admin_grant_refusal(p_actor uuid, p_role text, p_modules jsonb)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  a public.profiles;
  held text[];
begin
  select * into a from public.profiles where id = p_actor;
  if a.id is null or a.role = 'super_admin' then return null; end if;
  held := public.held_super_admin_modules(p_role, p_modules);
  if cardinality(held) > 0 then
    return format('Only the Super Admin can give someone %s.', array_to_string(held, ', '));
  end if;
  select array_agg(m) into held
    from jsonb_array_elements_text(coalesce(p_modules, '[]'::jsonb)) m
    where coalesce(a.modules_hidden, '[]'::jsonb) ? m;
  if cardinality(held) > 0 then
    return format('You cannot give someone %s: it is switched off for you.', array_to_string(held, ', '));
  end if;
  return null;
end $$;
revoke all on function public.admin_grant_refusal(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_grant_refusal(uuid, text, jsonb) to service_role;
