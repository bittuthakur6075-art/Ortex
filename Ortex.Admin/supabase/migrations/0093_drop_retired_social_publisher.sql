-- 0093: drop the retired social publisher (owner's decision, 2026-12-13).
--
-- The console's Marketing page became a read-only view of the separate
-- Marketing project in 0052, which left `social` (3 rows, last written
-- 2026-08-01) and `social_connections` (0 rows) in place with nothing reading
-- them. Nothing in the console, the phone or an edge function uses either.
--
-- Not touched: the `social-media` storage bucket and its policies (Marketing's
-- post images live in `social-media/marketing/`), the `marketing` table, and the
-- `social` MODULE key, which opens the Marketing page.

drop table if exists public.social_connections;

-- The approval guard trigger goes with the table; then its two functions.
drop table if exists public.social;
drop function if exists public.social_approval_guard();
drop function if exists public.social_status_allowed(jsonb);
