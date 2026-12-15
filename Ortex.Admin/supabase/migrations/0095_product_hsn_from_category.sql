-- 0095: a product with no HSN takes its category's.
--
-- A category carries the HSN its products inherit (Products & work -> category
-- -> Tax defaults), but only the console's product form copied it, and only for
-- a NEW product. Products from Excel imports, the phone and older records had
-- none (78 of 118 on 2026-12-15), so every quotation line picked from them came
-- in without an HSN and was flagged "fix before sending". From now on, in the
-- database, for every client:
--
--   * a product saved with a blank HSN takes its category's (matched by name,
--     as `doc.category` stores it, case and spaces ignored);
--   * a category that gets an HSN, a new one or a rename passes it to its
--     products that have none;
--   * a product's own HSN is never changed, and an invalid category HSN (not
--     4, 6 or 8 digits) is never copied.
--
-- Existing quotations and invoices are documents and are not touched.

create or replace function public.category_hsn_for(category text)
returns text language sql stable security definer set search_path = public as $$
  select btrim(c.doc ->> 'hsn')
  from public.categories c
  where lower(btrim(coalesce(c.doc ->> 'name', ''))) = lower(btrim(coalesce(category, '')))
    and btrim(coalesce(c.doc ->> 'hsn', '')) ~ '^[0-9]{4}([0-9]{2}){0,2}$'
  order by c.updated_at desc nulls last
  limit 1
$$;
revoke all on function public.category_hsn_for(text) from public, anon;

-- BEFORE: runs after aa_products_validate_doc (triggers fire by name).
create or replace function public.product_hsn_from_category()
returns trigger language plpgsql set search_path = public as $$
declare
  h text;
begin
  if btrim(coalesce(new.doc ->> 'hsn', '')) <> '' then
    return new;
  end if;
  h := public.category_hsn_for(new.doc ->> 'category');
  if h is not null then
    new.doc := jsonb_set(new.doc, '{hsn}', to_jsonb(h));
  end if;
  return new;
end $$;

drop trigger if exists ab_products_hsn_from_category on public.products;
create trigger ab_products_hsn_from_category
  before insert or update on public.products
  for each row execute function public.product_hsn_from_category();

-- AFTER on categories: hand a new or changed HSN (or a renamed shelf) to the
-- products on it that have none. Security definer: a person who may edit
-- categories need not have the products module.
create or replace function public.category_hsn_to_products()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  h text := btrim(coalesce(new.doc ->> 'hsn', ''));
  nm text := lower(btrim(coalesce(new.doc ->> 'name', '')));
begin
  if h !~ '^[0-9]{4}([0-9]{2}){0,2}$' or nm = '' then
    return null;
  end if;
  if tg_op = 'UPDATE'
     and h = btrim(coalesce(old.doc ->> 'hsn', ''))
     and nm = lower(btrim(coalesce(old.doc ->> 'name', ''))) then
    return null;
  end if;
  update public.products p
     set doc = jsonb_set(p.doc, '{hsn}', to_jsonb(h))
   where btrim(coalesce(p.doc ->> 'hsn', '')) = ''
     and lower(btrim(coalesce(p.doc ->> 'category', ''))) = nm;
  return null;
end $$;

drop trigger if exists category_hsn_to_products on public.categories;
create trigger category_hsn_to_products
  after insert or update on public.categories
  for each row execute function public.category_hsn_to_products();

-- Today's products with no HSN, once.
update public.products p
   set doc = jsonb_set(p.doc, '{hsn}', to_jsonb(public.category_hsn_for(p.doc ->> 'category')))
 where btrim(coalesce(p.doc ->> 'hsn', '')) = ''
   and public.category_hsn_for(p.doc ->> 'category') is not null;
