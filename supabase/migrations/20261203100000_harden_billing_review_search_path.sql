begin;

-- The function already schema-qualifies every table and the auth helper.
-- Pinning an empty search_path prevents object shadowing inside SECURITY DEFINER.
alter function public.review_billing_payment(uuid, public.billing_payment_status, text, uuid)
  set search_path = '';

commit;
