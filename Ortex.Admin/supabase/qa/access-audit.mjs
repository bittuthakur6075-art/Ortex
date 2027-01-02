// Who can reach what, from a throwaway database built out of every migration.
// Read-only and offline: node supabase/qa/access-audit.mjs (add --policies for every row rule).
import "./clock.mjs"
import { buildDb } from "./db.mjs"
const { db } = await buildDb()
const q=async(t,s)=>{console.log("\n## "+t);const r=await db.query(s);for(const x of r.rows)console.log(Object.values(x).map(v=>Array.isArray(v)?v.join(","):v).join(" | "));console.log("("+r.rows.length+")")}
await q("tables without RLS","select relname from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p') and not relrowsecurity")
await q("RLS on, no policy","select relname from pg_class c where relnamespace='public'::regnamespace and relkind='r' and relrowsecurity and not exists(select 1 from pg_policy p where p.polrelid=c.oid)")
await q("policies with bare true","select schemaname,tablename,policyname,cmd,roles,left(coalesce(qual,''),90),left(coalesce(with_check,''),90) from pg_policies where qual='true' or with_check='true' order by 2")
await q("policies for anon/public role","select schemaname,tablename,policyname,cmd,roles,left(coalesce(qual,''),160),left(coalesce(with_check,''),200) from pg_policies where roles && array['anon','public']::name[] order by 2")
await q("secdef without search_path","select proname from pg_proc where pronamespace='public'::regnamespace and prosecdef and (proconfig is null or not exists(select 1 from unnest(proconfig) c where c like 'search_path=%'))")
await q("secdef callable by anon","select proname,pg_get_function_identity_arguments(oid),prorettype::regtype from pg_proc where pronamespace='public'::regnamespace and prosecdef and has_function_privilege('anon',oid,'execute') order by 1")
await q("secdef callable by authenticated, no obvious caller check, not trigger","select proname,pg_get_function_identity_arguments(oid) from pg_proc where pronamespace='public'::regnamespace and prosecdef and prorettype<>'trigger'::regtype and has_function_privilege('authenticated',oid,'execute') and prosrc !~* 'auth\\.uid|is_admin|is_super_admin|has_module_access|is_payroll|is_owner|acting_user|is_staff|is_active' order by 1")
await q("views (security_invoker?)","select relname,reloptions,has_table_privilege('anon',oid,'select') anon,has_table_privilege('authenticated',oid,'select') auth from pg_class where relnamespace='public'::regnamespace and relkind='v'")
await q("anon table grants","select relname,has_table_privilege('anon',oid,'select') s,has_table_privilege('anon',oid,'insert') i,has_table_privilege('anon',oid,'update') u,has_table_privilege('anon',oid,'delete') d from pg_class where relnamespace='public'::regnamespace and relkind='r' and (has_table_privilege('anon',oid,'select') or has_table_privilege('anon',oid,'insert'))")
if (process.argv.includes("--policies")) await q("all policies","select tablename,policyname,cmd,roles,regexp_replace(coalesce(qual,'-'),'\\s+',' ','g'),regexp_replace(coalesce(with_check,'-'),'\\s+',' ','g') from pg_policies order by 1,3")
process.exit(0)
