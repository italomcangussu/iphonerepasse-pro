-- Complemento da correção do meio-dia (migration 20261211130000): registro no próprio dia de Fortaleza.
-- O UPDATE abaixo é o mesmo da migration: ela roda antes destas linhas existirem.
insert into public.tenants (id, name, is_primary) values (private.primary_tenant_id(), 'iPhone Repasse', true) on conflict do nothing;
insert into public.creditors (id, name) values ('cred_same', 'Credor Teste');
insert into public.payable_debts (id, creditor_id, creditor_name, original_amount, remaining_amount)
values ('pd_same', 'cred_same', 'Credor Teste', 10000, 10000);

insert into public.payable_debt_payments (id, payable_debt_id, amount, payment_method, account, paid_at, created_at) values
  -- à noite (21:41 de 04/09 em Fortaleza), dia escolhido à mão: só a hora estava inventada
  ('pay_same', 'pd_same', 2298, 'Pix', 'Conta Bancária', '2026-09-04 12:00:00-03', '2026-09-05 00:41:00+00'),
  -- data retroativa (01/09, lançada em 04/09): fica como está
  ('pay_back2', 'pd_same', 100, 'Pix', 'Conta Bancária', '2026-09-01 12:00:00-03', '2026-09-05 00:45:00+00');

with noon_payments as (
  select id, paid_at as old_paid_at, created_at
  from public.payable_debt_payments
  where to_char(paid_at at time zone 'America/Fortaleza', 'HH24:MI:SS') = '12:00:00'
    and (paid_at at time zone 'America/Fortaleza')::date = (created_at at time zone 'America/Fortaleza')::date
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
  assert (select paid_at from public.payable_debt_payments where id = 'pay_same') = '2026-09-05 00:41:00+00',
    'ganha a hora real no mesmo dia';
  assert (select date from public.transactions where payable_debt_payment_id = 'pay_same') = '2026-09-05 00:41:00+00',
    'lançamento acompanha';
  assert (select paid_at from public.payable_debt_payments where id = 'pay_back2') = '2026-09-01 12:00:00-03',
    'data retroativa não muda';
end $$;
