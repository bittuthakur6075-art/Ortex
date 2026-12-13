-- 0094: a new enquiry with no owner goes to S L Thakur (owner's decision, 2026-12-13).
--
-- Website forms, Anu's calls, the Excel import and the console all insert into
-- `enquiries`; some of them (website, Anu) cannot name an owner, so the default
-- lives here and covers every writer. A row that arrives with an owner keeps it. Editing later
-- ("Unassigned") is not touched: this fires on INSERT only.
--
-- To change the default person, replace the literal in this function in a new
-- migration, and DEFAULT_LEAD_OWNER in src/lib/leadOwner.js.

-- It runs AFTER the insert on purpose: the anonymous insert policy (0050, 0079)
-- refuses a row that arrives with an owner, and a BEFORE trigger would put one
-- there before that check. The function is security definer so the follow-up
-- write is not subject to the caller's row security; it touches only doc.owner
-- of the row just inserted.

create or replace function public.enquiry_default_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(btrim(new.doc ->> 'owner'), '') = '' then
    update public.enquiries
       set doc = jsonb_set(coalesce(doc, '{}'::jsonb), '{owner}', to_jsonb('S L Thakur'::text))
     where id = new.id;
  end if;
  return null;
end;
$$;

revoke all on function public.enquiry_default_owner() from public, anon, authenticated;

drop trigger if exists ab_enquiries_default_owner on public.enquiries;
create trigger ab_enquiries_default_owner
  after insert on public.enquiries
  for each row execute function public.enquiry_default_owner();
