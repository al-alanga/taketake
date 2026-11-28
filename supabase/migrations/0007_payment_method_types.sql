alter table public.leads
  drop constraint if exists leads_payment_preference_check;

alter table public.leads
  add constraint leads_payment_preference_check
  check (
    payment_preference is null or payment_preference in (
      'M-Pesa — API online',
      'M-Pesa — carteira manual',
      'e-Mola — carteira manual',
      'Transferência bancária'
    )
  );
