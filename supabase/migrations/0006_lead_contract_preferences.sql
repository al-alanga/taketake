alter table public.leads
  add column if not exists selected_plan text,
  add column if not exists payment_preference text,
  add column if not exists contract_intent boolean not null default false;

alter table public.leads
  add constraint leads_selected_plan_check
    check (selected_plan is null or selected_plan in ('Commerce', 'Growth')),
  add constraint leads_payment_preference_check
    check (payment_preference is null or payment_preference in ('M-Pesa mensal', 'Transferência bancária', 'Outra carteira móvel'));
