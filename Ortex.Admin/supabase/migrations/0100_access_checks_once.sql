-- 0100: the row rules ask "may this person open this module / this company?" once per
-- query, not once per row.
--
-- A rule written as has_module_access('enquiries') and has_company_access(company_id) ran
-- both functions for every row it read, and each one looks up the profile, the role's
-- grants and the module switches: 2,000 leads cost 4,000 lookups, about 40 ms of database
-- time for one list and seconds when many people open it together. Wrapped in a scalar
-- sub-select, the planner runs each once and compares the answer (measured on 2,000 leads
-- with 1,000 users: 43 ms to 2 ms). WHO may see and change WHAT is unchanged: every rule
-- keeps its own words, only the calls inside it are wrapped.

-- The companies this person may work in, from the same function the rules used.
create or replace function public.my_company_ids()
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(c.id), '{}') from public.companies c where public.has_company_access(c.id);
$$;
revoke all on function public.my_company_ids() from public, anon;
grant execute on function public.my_company_ids() to authenticated, service_role;

do $$
declare
  p record;
  v_using text;
  v_check text;
  function_call constant text := '(?<!SELECT )(has_module_access\(''[a-z-]+''::text\)|is_admin\(\)|is_super_admin\(\)|is_active_staff\(\)|is_staff_role\(\)|is_payroll\(\)|is_owner\(\))';
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
      from pg_policies
     where schemaname = 'public'
       and tablename in ('enquiries', 'customers', 'quotations', 'invoices', 'payments', 'products', 'audit_log')
       and 'anon' <> all (roles)
       and concat(qual, with_check) ~ 'has_module_access|has_company_access|is_admin'
  loop
    v_using := regexp_replace(p.qual, function_call, '(select \1)', 'g');
    v_check := regexp_replace(p.with_check, function_call, '(select \1)', 'g');
    v_using := replace(v_using, 'has_company_access(company_id)', 'company_id = any ((select public.my_company_ids())::text[])');
    v_check := replace(v_check, 'has_company_access(company_id)', 'company_id = any ((select public.my_company_ids())::text[])');
    execute format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename)
      || case when v_using is not null then ' using (' || v_using || ')' else '' end
      || case when v_check is not null then ' with check (' || v_check || ')' else '' end;
  end loop;
end $$;
