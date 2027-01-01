-- 2026-12-03 · BIL-11 review of #1252: two runs of the inFakt sync could issue two invoices
-- for one sale (the "no document yet" check and the inFakt call were not atomic).
--
-- New invoice_status `issuing`: a run claims the sale with a conditional UPDATE
-- (`where infakt_invoice_id is null and invoice_status in ('pending','failed')`)
-- before it calls inFakt, so a second run finds nothing to claim. A sale stays
-- `issuing` when the run died mid-way or inFakt issued a document Strummy could
-- not store (`invoice_error = 'orphan_document: …'`): it is never claimed again
-- automatically, because a document may already exist in inFakt.
--
-- Expand only: the old values stay valid, the running code never writes `issuing`.
alter table public.package_purchases
  drop constraint if exists package_purchases_invoice_status_check;

-- pending: not sent to inFakt yet · issuing: a run holds it, or it awaits a manual check ·
-- issued · failed: inFakt refused, retry · skipped: no inFakt key (dev, CI).
alter table public.package_purchases
  add constraint package_purchases_invoice_status_check check (
    invoice_status = any (array['pending', 'issuing', 'issued', 'failed', 'skipped'])
  );
