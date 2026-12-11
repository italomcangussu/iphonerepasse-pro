-- Correção dos pagamentos de dívida ativa gravados ao meio-dia (migration 20261211120000).
-- O UPDATE abaixo é o mesmo da migration: ela roda antes destas linhas existirem.
insert into public.tenants (id, name, is_primary) values (private.primary_tenant_id(), 'iPhone Repasse', true) on conflict do nothing;
insert into public.creditors (id, name) values ('cred_noon', 'Credor Teste');
insert into public.payable_debts (id, creditor_id, creditor_name, original_amount, remaining_amount)
values ('pd_noon', 'cred_noon', 'Credor Teste', 10000, 10000);

insert into public.payable_debt_payments (id, payable_debt_id, amount, payment_method, account, paid_at, created_at) values
  -- à noite (21:43 de 10/12 em Fortaleza): bugada, foi para 11/12 às 12:00
  ('pay_night', 'pd_noon', 2105, 'Pix', 'Conta Bancária', '2026-12-11 12:00:00-03', '2026-12-11 00:43:00+00'),
  -- de dia (10:15 de 10/12): bugada, hora inventada
  ('pay_day', 'pd_noon', 300, 'Pix', 'Conta Bancária', '2026-12-10 12:00:00-03', '2026-12-10 13:15:00+00'),
  -- data escolhida de propósito (05/12, lançada em 10/12): fica como está
  ('pay_back', 'pd_noon', 100, 'Pix', 'Conta Bancária', '2026-12-05 12:00:00-03', '2026-12-10 13:20:00+00');

with noon_payments as (
  select id, paid_at as old_paid_at, created_at
  from public.payable_debt_payments
  where to_char(paid_at at time zone 'America/Fortaleza', 'HH24:MI:SS') = '12:00:00'
    and (paid_at at time zone 'America/Fortaleza')::date = (created_at at time zone 'UTC')::date
),
fixed_transactions as (
  update public.transactions t
  set date = n.created_at,
      updated_at = now()
  from noon_payments n
  where t.payable_debt_payment_id = n.id
    and t.date = n.old_paid_at
  returning t.id
)
update public.payable_debt_payments p
set paid_at = n.created_at
from noon_payments n
where p.id = n.id;

do $$ begin
  assert (select paid_at from public.payable_debt_payments where id = 'pay_night') = '2026-12-11 00:43:00+00',
    'noturna volta para 10/12 às 21:43';
  assert (select paid_at from public.payable_debt_payments where id = 'pay_day') = '2026-12-10 13:15:00+00',
    'diurna ganha a hora real';
  assert (select paid_at from public.payable_debt_payments where id = 'pay_back') = '2026-12-05 12:00:00-03',
    'data escolhida de propósito não muda';
  assert (select date from public.transactions where payable_debt_payment_id = 'pay_night') = '2026-12-11 00:43:00+00',
    'lançamento da noturna acompanha';
  assert (select date from public.transactions where payable_debt_payment_id = 'pay_back') = '2026-12-05 12:00:00-03',
    'lançamento da retroativa não muda';
  assert (select remaining_amount from public.payable_debts where id = 'pd_noon') = 7495,
    'saldo da dívida não muda';
end $$;
