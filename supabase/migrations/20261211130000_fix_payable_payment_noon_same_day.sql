-- Complemento de 20261211120000: pagamentos de dívida ativa ainda ao meio-dia cuja data já estava
-- certa (lançados à noite com o dia de Fortaleza escolhido à mão). Data de paid_at em Fortaleza igual
-- à data de created_at em Fortaleza = a pessoa registrou no próprio dia: o momento real é o created_at.
-- Mesma regra da tela hoje (data de hoje grava o momento real). O lançamento financeiro acompanha.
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
