-- 0090_customer_product_guards.sql
--
-- The console's forms check a customer's phone, email, GSTIN and state, and a
-- product's prices and HSN, but only in the browser. The phone app, an old tab or a
-- direct API call wrote whatever it liked ("abc" as a phone, "ZZ" as a GSTIN, a
-- 10 MB record). These two triggers are the same checks, in the database.
--
-- DELIBERATELY NARROW, so no lead and no import is ever lost to them:
--   * they run only on a DIRECT write (pg_trigger_depth() = 1). A customer made
--     by upsert_customer_from() out of a website, voice or imported enquiry is
--     written inside another trigger and is left alone: that path must never fail;
--   * they skip a record that carries a Tally stamp (doc.tally);
--   * on an UPDATE they judge only the fields that CHANGED, so a legacy row with
--     an old bad value can still be edited for something else;
--   * an empty value is fine: nothing here makes a field required.

-- ---- customers ---------------------------------------------------------------------------

create or replace function public.customers_validate_doc()
returns trigger language plpgsql set search_path = public as $$
declare
  d jsonb := new.doc;
  o jsonb := case when tg_op = 'UPDATE' then old.doc else '{}'::jsonb end;
  v text;
  digits text;
begin
  if pg_trigger_depth() > 1 or d ? 'tally' then
    return new;
  end if;

  if octet_length(d::text) > 65536 then
    raise exception 'This customer record is too large to save.';
  end if;

  v := btrim(coalesce(d ->> 'phone', ''));
  if v <> '' and v is distinct from btrim(coalesce(o ->> 'phone', '')) then
    digits := regexp_replace(v, '\D', '', 'g');
    if v ~ '[^0-9 +()./-]' or length(digits) < 8 or length(digits) > 13 then
      raise exception 'That is not a valid phone number.';
    end if;
  end if;

  v := btrim(coalesce(d ->> 'email', ''));
  if v <> '' and v is distinct from btrim(coalesce(o ->> 'email', '')) then
    if v ~ '\s' or v !~ '^[^@]+@[^@]+\.[A-Za-z]{2,24}$' then
      raise exception 'That does not look like an email address.';
    end if;
  end if;

  v := upper(btrim(coalesce(d ->> 'gstin', '')));
  if v <> '' and v is distinct from upper(btrim(coalesce(o ->> 'gstin', ''))) then
    if v !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$' then
      raise exception 'A GSTIN is 15 characters, like 07AABCU9603R1ZP.';
    end if;
  end if;

  v := btrim(coalesce(d ->> 'stateCode', ''));
  if v <> '' and v is distinct from btrim(coalesce(o ->> 'stateCode', '')) then
    if v !~ '^[0-9]{2}$' then
      raise exception 'Choose a state from the list.';
    end if;
  end if;

  return new;
end $$;

drop trigger if exists aa_customers_validate_doc on public.customers;
create trigger aa_customers_validate_doc
  before insert or update on public.customers
  for each row execute function public.customers_validate_doc();

-- ---- products ----------------------------------------------------------------------------

create or replace function public.products_validate_doc()
returns trigger language plpgsql set search_path = public as $$
declare
  d jsonb := new.doc;
  o jsonb := case when tg_op = 'UPDATE' then old.doc else '{}'::jsonb end;
  k text;
  v text;
begin
  if pg_trigger_depth() > 1 or d ? 'tally' then
    return new;
  end if;

  if octet_length(d::text) > 131072 then
    raise exception 'This product record is too large to save.';
  end if;

  foreach k in array array['basePrice', 'costPrice'] loop
    v := btrim(coalesce(d ->> k, ''));
    if v <> '' and v is distinct from btrim(coalesce(o ->> k, '')) then
      if v !~ '^-?[0-9]+(\.[0-9]+)?$' then
        raise exception 'A price must be a number.';
      end if;
      if v::numeric < 0 or v::numeric > 1000000000 then
        raise exception 'A price must be between 0 and 100 crore.';
      end if;
    end if;
  end loop;

  v := btrim(coalesce(d ->> 'hsn', ''));
  if v <> '' and v is distinct from btrim(coalesce(o ->> 'hsn', '')) then
    if v !~ '^[0-9]{4}([0-9]{2}){0,2}$' then
      raise exception 'An HSN code is 4, 6 or 8 digits.';
    end if;
  end if;

  v := btrim(coalesce(d ->> 'moq', ''));
  if v <> '' and v is distinct from btrim(coalesce(o ->> 'moq', '')) then
    if v !~ '^[0-9]{1,8}$' or v::bigint < 1 then
      raise exception 'The minimum order must be a whole number of 1 or more.';
    end if;
  end if;

  return new;
end $$;

drop trigger if exists aa_products_validate_doc on public.products;
create trigger aa_products_validate_doc
  before insert or update on public.products
  for each row execute function public.products_validate_doc();
