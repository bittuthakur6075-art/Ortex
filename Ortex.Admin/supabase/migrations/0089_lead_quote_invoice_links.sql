-- 0089_lead_quote_invoice_links.sql
--
-- The chain lead -> quotation -> invoice -> payment is held together by ids kept
-- inside each document (quotation.enquiryId, invoice.quotationId,
-- payment.invoiceId). Payments already settle their invoice in SQL (0066). The
-- two hops before it only worked while every client remembered to do the extra
-- write, and the phone, a stale tab or a failed second save did not:
--
--   * An enquiry stayed "quoted" after its quotation was accepted or invoiced
--     (production, 2026-11-28: two recent leads, both already invoiced).
--   * A quotation stayed "invoiced" with an invoice that was deleted or cancelled,
--     so it could never be invoiced again (four such rows).
--   * Nothing stopped two live invoices for one quotation.
--
-- So the database now does what the console always meant:
--   1. one LIVE invoice per quotation per company (a unique index; a cancelled
--      invoice does not count);
--   2. a quotation moving to sent, accepted, invoiced or rejected moves the lead it
--      came from (quoted / won / lost), forward only, and a rejection closes the
--      lead only when no other quotation for it is still alive;
--   3. cancelling or deleting an invoice reopens its quotation (invoiced ->
--      accepted, link cleared), so it can be invoiced again;
--   4. a one-time repair of quotations whose invoice was deleted, and a catch-up of
--      the leads that are already behind.
-- Nothing here deletes data or touches a payment.

-- ---- 1. one live invoice per quotation -------------------------------------------------

do $$
begin
  if exists (
    select 1 from public.invoices
     where coalesce(doc ->> 'quotationId', '') <> '' and coalesce(doc ->> 'status', '') <> 'cancelled'
     group by company_id, doc ->> 'quotationId'
    having count(*) > 1
  ) then
    raise notice '0089: some quotations already have more than one live invoice; invoices_quotation_key was NOT created (cancel the extras, then create it).';
  else
    create unique index if not exists invoices_quotation_key
      on public.invoices (company_id, (doc ->> 'quotationId'))
      where coalesce(doc ->> 'quotationId', '') <> '' and coalesce(doc ->> 'status', '') <> 'cancelled';
  end if;
end $$;

-- ---- 2. quotation -> lead --------------------------------------------------------------

create or replace function public.quotation_sync_enquiry()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  eid uuid;
  qstatus text := new.doc ->> 'status';
  cur text;
  stamp text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  -- Fires when the status moves, or when the quotation is newly linked to a lead
  -- (a sent or accepted quotation linked later must still move that lead).
  if tg_op = 'UPDATE'
     and qstatus is not distinct from (old.doc ->> 'status')
     and (new.doc ->> 'enquiryId') is not distinct from (old.doc ->> 'enquiryId') then
    return null;
  end if;
  if coalesce(new.doc ->> 'enquiryId', '') = '' then
    return null;
  end if;
  begin
    eid := (new.doc ->> 'enquiryId')::uuid;
  exception when others then
    return null;
  end;

  select doc ->> 'status' into cur from public.enquiries where id = eid;
  if not found then
    return null;
  end if;

  if qstatus in ('accepted', 'invoiced') then
    if cur is distinct from 'won' then
      update public.enquiries
         set doc = doc || jsonb_build_object(
               'status', 'won',
               'statusAt', coalesce(doc -> 'statusAt', '{}'::jsonb) || jsonb_build_object('won', stamp))
       where id = eid;
    end if;
  elsif qstatus = 'sent' then
    if cur in ('new', 'contacted', 'qualified') then
      update public.enquiries
         set doc = doc || jsonb_build_object(
               'status', 'quoted',
               'statusAt', coalesce(doc -> 'statusAt', '{}'::jsonb) || jsonb_build_object('quoted', stamp))
       where id = eid;
    end if;
  elsif qstatus = 'rejected' then
    if cur in ('new', 'contacted', 'qualified', 'quoted')
       and not exists (
         select 1 from public.quotations o
          where o.id <> new.id
            and o.doc ->> 'enquiryId' = new.doc ->> 'enquiryId'
            and coalesce(o.doc ->> 'status', '') in ('draft', 'sent', 'accepted', 'invoiced')
       ) then
      update public.enquiries
         set doc = doc || jsonb_build_object(
               'status', 'lost',
               'statusAt', coalesce(doc -> 'statusAt', '{}'::jsonb) || jsonb_build_object('lost', stamp))
                       || case when coalesce(new.doc ->> 'lostReason', '') <> ''
                               then jsonb_build_object('lostReason', new.doc ->> 'lostReason') else '{}'::jsonb end
       where id = eid;
    end if;
  end if;
  return null;
end $$;

drop trigger if exists quotations_sync_enquiry on public.quotations;
create trigger quotations_sync_enquiry
  after insert or update on public.quotations
  for each row execute function public.quotation_sync_enquiry();

-- ---- 3. invoice -> quotation -------------------------------------------------------------

create or replace function public.invoice_release_quotation()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  qid uuid;
  gone boolean;
begin
  gone := tg_op = 'DELETE';
  if not gone then
    -- only the moment it turns cancelled
    if coalesce(new.doc ->> 'status', '') <> 'cancelled' or coalesce(old.doc ->> 'status', '') = 'cancelled' then
      return null;
    end if;
  end if;
  if coalesce(old.doc ->> 'quotationId', '') = '' then
    return null;
  end if;
  begin
    qid := (old.doc ->> 'quotationId')::uuid;
  exception when others then
    return null;
  end;
  update public.quotations
     set doc = (doc - 'invoiceId') || jsonb_build_object('status', 'accepted')
   where id = qid
     and doc ->> 'invoiceId' = old.id::text
     and coalesce(doc ->> 'status', '') = 'invoiced';
  return null;
end $$;

drop trigger if exists invoices_release_quotation on public.invoices;
create trigger invoices_release_quotation
  after update or delete on public.invoices
  for each row execute function public.invoice_release_quotation();

-- ---- 4a. quotations stuck at "invoiced" whose invoice is gone ---------------------------
-- Only where the quotation names an invoice that no longer exists (deleted before
-- this migration) and no live invoice points back at it. A quotation "invoiced"
-- with no link at all may have been invoiced outside the console, so it is left.

update public.quotations q
   set doc = (q.doc - 'invoiceId') || jsonb_build_object('status', 'accepted')
 where coalesce(q.doc ->> 'status', '') = 'invoiced'
   and coalesce(q.doc ->> 'invoiceId', '') <> ''
   and not exists (select 1 from public.invoices i where i.id::text = q.doc ->> 'invoiceId' and coalesce(i.doc ->> 'status', '') <> 'cancelled')
   and not exists (select 1 from public.invoices i where i.doc ->> 'quotationId' = q.id::text and coalesce(i.doc ->> 'status', '') <> 'cancelled');

-- ---- 4b. catch up the leads already behind ------------------------------------------------

update public.enquiries e
   set doc = e.doc || jsonb_build_object(
         'status', 'won',
         'statusAt', coalesce(e.doc -> 'statusAt', '{}'::jsonb)
                     || jsonb_build_object('won', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
 where coalesce(e.doc ->> 'status', '') <> 'won'
   and exists (
     select 1 from public.quotations q
      where q.doc ->> 'enquiryId' = e.id::text
        and coalesce(q.doc ->> 'status', '') in ('accepted', 'invoiced'));
