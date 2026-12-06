-- 0092_refuse_junk_enquiries.sql
--
-- A website enquiry with a keyboard-mash name ("xxxxxxxxxx"), a placeholder email
-- ("xyx@gmail.com", "test@...") or a placeholder phone (9999999999, 1234567890) is
-- refused, not stored and not moved to spam (owner's decision 2026-12-06). The
-- website forms check the same things first (`lib/validators.js` in Ortex.Web and
-- Ortex.Web.Main); this is the second line, for a request that skips the form.
--
-- Only an ANONYMOUS insert is checked: staff and imports keep full control of what
-- they enter. A blank field is fine here (the form decides what is required); only a
-- value that is present and fake is refused. The error code 22023 is one the site
-- treats as a permanent refusal: the form keeps its input and offers WhatsApp.
--
-- Written, NOT applied. A plain trigger, no data is rewritten.

create or replace function public.enquiries_refuse_junk()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_name text := lower(coalesce(new.doc->'customer'->>'name', ''));
  v_letters text;
  v_email text := lower(trim(coalesce(new.doc->'customer'->>'email', '')));
  v_local text;
  v_host text;
  v_phone text := regexp_replace(coalesce(new.doc->'customer'->>'phone', ''), '\D', '', 'g');
begin
  if coalesce(auth.role(), '') <> 'anon' then
    return new;
  end if;

  v_letters := regexp_replace(v_name, '[^[:alpha:]]', '', 'g');
  if v_letters <> '' and (
       v_letters ~ '(.)\1{3,}'
    or v_letters ~ '^(test|testing|asdf|asdfgh|qwerty|qwe|abc|abcd|xyz|demo|dummy|fake|sample|none|nil|name|user)$'
  ) then
    raise exception 'Please enter your real name.' using errcode = '22023';
  end if;

  if v_email like '%@%' then
    v_local := regexp_replace(split_part(v_email, '@', 1), '[^a-z]', '', 'g');
    v_host := split_part(v_email, '@', 2);
    if v_local ~ '^(test|testing|abc|abcd|xyz|xyx|xxx|asdf|qwerty|demo|dummy|fake|sample|none|noemail|mail|email|user|name)$'
       or v_local ~ '(.)\1{3,}'
       or v_host ~ '^(example|test|mailinator|yopmail)\.' then
      raise exception 'Please enter your real email address.' using errcode = '22023';
    end if;
  end if;

  if length(v_phone) >= 10 and (v_phone ~ '^(\d)\1+$' or right(v_phone, 10) in ('1234567890', '0123456789', '9876543210')) then
    raise exception 'Please enter your real phone number.' using errcode = '22023';
  end if;

  return new;
end $$;
revoke all on function public.enquiries_refuse_junk() from public, anon, authenticated;

drop trigger if exists enquiries_refuse_junk on public.enquiries;
create trigger enquiries_refuse_junk
  before insert on public.enquiries
  for each row execute function public.enquiries_refuse_junk();
