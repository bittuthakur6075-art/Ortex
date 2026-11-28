-- 0091_lead_and_customer_ids.sql
--
-- Every business record people talk about should carry a readable ID, the way
-- quotations (QTN-2627-0137), invoices (INV-2627-0042) and payments
-- (PAY-2627-0072) already do. Two kinds did not:
--
--   * LEADS (enquiries): only the 24 website and voice ones had a reference
--     (ORT-087Q37CQFTX); 1,004 of 1,028, the phone, imported and console-made
--     ones, had none. They now get LD-2627-0001, numbered in the order they came
--     in, per company (Aman AMNLD-, Medinetix MDXLD-, Nidhi NDHLD-).
--   * CUSTOMERS: none had one. They now get CUS-00001 (a customer is for life, so
--     no financial-year part), per company (AMNCUS-, MDXCUS-, NDHCUS-).
--
-- A reference that already exists is never replaced: the ORT-… ones a visitor was
-- shown stay exactly as they are. The prefix is the company's own when its
-- `numbering` block names one (`leadPrefix`, `customerPrefix`), else the default.
--
-- New rows are numbered by a BEFORE INSERT trigger, so the console, the phone, an
-- import, Anu and the enquiry-to-customer trigger all get one, and none can forget.
-- Counters are the same `sequences` table the documents use, taken atomically.
-- Nothing here is ever required of a caller: a lead or customer is never refused
-- for want of a number.

-- ---- helpers ------------------------------------------------------------------------------

-- Indian financial year (April to March) as the documents print it: 2026-11 -> "2627".
create or replace function public.fy_code(p_ts timestamptz)
returns text language sql immutable as $$
  select lpad((s % 100)::text, 2, '0') || lpad(((s + 1) % 100)::text, 2, '0')
    from (select (extract(year from (p_ts at time zone 'Asia/Kolkata'))::int
                  - case when extract(month from (p_ts at time zone 'Asia/Kolkata')) < 4 then 1 else 0 end) as s) t
$$;

-- The next number in a series, atomically. Internal: the triggers below call it.
create or replace function public.take_sequence(p_key text)
returns int language plpgsql security definer set search_path = public as $$
declare
  v int;
begin
  insert into public.sequences (series, value) values (p_key, 1) on conflict (series) do nothing;
  update public.sequences set value = value + 1 where series = p_key returning value - 1 into v;
  return v;
end $$;
revoke all on function public.take_sequence(text) from public, anon, authenticated;

-- The prefix for a kind of ID ('lead' | 'customer') in a company.
create or replace function public.id_prefix(p_company text, p_kind text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    nullif(btrim((select c.doc -> 'numbering' ->> (p_kind || 'Prefix') from public.companies c where c.id = p_company)), ''),
    case p_kind
      when 'lead' then case p_company when 'aman' then 'AMNLD' when 'medinetix' then 'MDXLD' when 'nidhi' then 'NDHLD' else 'LD' end
      else case p_company when 'aman' then 'AMNCUS' when 'medinetix' then 'MDXCUS' when 'nidhi' then 'NDHCUS' else 'CUS' end
    end)
$$;

-- ---- new leads ----------------------------------------------------------------------------

create or replace function public.enquiries_assign_reference()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  co text := coalesce(new.company_id, 'ortex');
  ref text;
  tries int := 0;
begin
  if btrim(coalesce(new.doc ->> 'reference', '')) <> '' then
    return new;
  end if;
  loop
    ref := public.id_prefix(co, 'lead') || '-' || public.fy_code(coalesce(new.created_at, now()))
           || '-' || lpad(public.take_sequence(co || ':lead')::text, 4, '0');
    -- Two companies sharing a prefix must not collide on the global unique reference.
    exit when not exists (select 1 from public.enquiries e where e.doc ->> 'reference' = ref) or tries >= 5;
    tries := tries + 1;
  end loop;
  new.doc := new.doc || jsonb_build_object('reference', ref);
  return new;
end $$;

drop trigger if exists aa0_enquiries_reference on public.enquiries;
create trigger aa0_enquiries_reference
  before insert on public.enquiries
  for each row execute function public.enquiries_assign_reference();

-- ---- new customers -----------------------------------------------------------------------

create or replace function public.customers_assign_number()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  co text := coalesce(new.company_id, 'ortex');
  num text;
  tries int := 0;
begin
  if btrim(coalesce(new.doc ->> 'number', '')) <> '' then
    return new;
  end if;
  loop
    num := public.id_prefix(co, 'customer') || '-' || lpad(public.take_sequence(co || ':customer')::text, 5, '0');
    exit when not exists (select 1 from public.customers c where c.company_id is not distinct from new.company_id and c.doc ->> 'number' = num) or tries >= 5;
    tries := tries + 1;
  end loop;
  new.doc := new.doc || jsonb_build_object('number', num);
  return new;
end $$;

drop trigger if exists aa0_customers_number on public.customers;
create trigger aa0_customers_number
  before insert on public.customers
  for each row execute function public.customers_assign_number();

-- ---- numbering what already exists, oldest first -----------------------------------------
-- Triggers (audit, push, the enquiry-to-customer sync, the validators) are switched
-- off for this one statement block: it must not log two thousand edits, ring phones
-- or move any "updated at". Both tables are locked for the transaction, so nothing
-- can slip in unnumbered or unaudited meanwhile.

alter table public.enquiries disable trigger user;
alter table public.customers disable trigger user;

create temp table _lead_todo on commit drop as
select e.id,
       coalesce(e.company_id, 'ortex') as co,
       e.created_at,
       row_number() over (partition by coalesce(e.company_id, 'ortex') order by e.created_at, e.id) as n,
       -- after the counter AND after any number of this series already in use
       greatest(
         coalesce((select s.value from public.sequences s where s.series = coalesce(e.company_id, 'ortex') || ':lead'), 1) - 1,
         coalesce((select max(((regexp_match(x.doc ->> 'reference', '-([0-9]+)$'))[1])::int)
                     from public.enquiries x
                    where coalesce(x.company_id, 'ortex') = coalesce(e.company_id, 'ortex')
                      and x.doc ->> 'reference' like public.id_prefix(coalesce(e.company_id, 'ortex'), 'lead') || '-%'
                      and x.doc ->> 'reference' ~ '-[0-9]+$'), 0)) as done
  from public.enquiries e
 where btrim(coalesce(e.doc ->> 'reference', '')) = '';

update public.enquiries e
   set doc = e.doc || jsonb_build_object('reference',
         public.id_prefix(t.co, 'lead') || '-' || public.fy_code(t.created_at) || '-' || lpad((t.done + t.n)::text, 4, '0'))
  from _lead_todo t
 where e.id = t.id;

-- The counter stands one past the last number handed out.
insert into public.sequences (series, value)
select co || ':lead', max(done + n) + 1 from _lead_todo group by co
on conflict (series) do update set value = excluded.value;

create temp table _customer_todo on commit drop as
select c.id,
       coalesce(c.company_id, 'ortex') as co,
       row_number() over (partition by coalesce(c.company_id, 'ortex') order by c.created_at, c.id) as n,
       greatest(
         coalesce((select s.value from public.sequences s where s.series = coalesce(c.company_id, 'ortex') || ':customer'), 1) - 1,
         coalesce((select max(((regexp_match(x.doc ->> 'number', '-([0-9]+)$'))[1])::int)
                     from public.customers x
                    where x.company_id is not distinct from c.company_id
                      and x.doc ->> 'number' like public.id_prefix(coalesce(c.company_id, 'ortex'), 'customer') || '-%'
                      and x.doc ->> 'number' ~ '-[0-9]+$'), 0)) as done
  from public.customers c
 where btrim(coalesce(c.doc ->> 'number', '')) = '';

update public.customers c
   set doc = c.doc || jsonb_build_object('number', public.id_prefix(t.co, 'customer') || '-' || lpad((t.done + t.n)::text, 5, '0'))
  from _customer_todo t
 where c.id = t.id;

insert into public.sequences (series, value)
select co || ':customer', max(done + n) + 1 from _customer_todo group by co
on conflict (series) do update set value = excluded.value;

alter table public.enquiries enable trigger user;
alter table public.customers enable trigger user;

-- ---- no two customers of a company share a number --------------------------------------

do $$
begin
  if exists (
    select 1 from public.customers
     where btrim(coalesce(doc ->> 'number', '')) <> ''
     group by company_id, doc ->> 'number' having count(*) > 1
  ) then
    raise notice '0091: duplicate customer numbers exist; customers_number_key was NOT created.';
  else
    create unique index if not exists customers_number_key
      on public.customers (company_id, (doc ->> 'number'))
      where btrim(coalesce(doc ->> 'number', '')) <> '';
  end if;
end $$;
