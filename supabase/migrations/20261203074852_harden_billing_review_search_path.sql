-- Reconciles the migration version recorded by the active Supabase project.
-- Restrict the SECURITY DEFINER function's object resolution to schema-qualified
-- names, preventing shadowing through writable schemas.
begin;

alter function public.review_billing_payment(uuid, public.billing_payment_status, text, uuid)
  set search_path = '';

commit;
