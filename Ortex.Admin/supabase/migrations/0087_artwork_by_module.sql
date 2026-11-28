-- 0087_artwork_by_module.sql
--
-- Customer artwork (logos, print files from the website quote calculator) was
-- readable and deletable by ANY active staff login (0009: is_active_staff()),
-- including the gate-kiosk account. Artwork belongs to a lead, so it now follows
-- the lead modules: whoever may open Enquiries, Voice calls or Quotations (Admins
-- included, through has_module_access) can read or delete it, nobody else.
-- Uploading stays the anonymous, enquiry-bound policy from 0079.

drop policy if exists staff_read_artwork on storage.objects;
create policy staff_read_artwork on storage.objects
  for select to authenticated
  using (
    bucket_id = 'artwork'
    and (public.has_module_access('enquiries')
      or public.has_module_access('voice-leads')
      or public.has_module_access('quotations'))
  );

drop policy if exists staff_manage_artwork on storage.objects;
create policy staff_manage_artwork on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'artwork'
    and (public.has_module_access('enquiries')
      or public.has_module_access('voice-leads')
      or public.has_module_access('quotations'))
  );
