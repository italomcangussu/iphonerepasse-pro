-- Pagamentos de dívida ativa gravados com a hora inventada (meio-dia) e, à noite, no dia seguinte.
-- A tela usava o "hoje" em UTC como data padrão e fixava 12:00 ao salvar. O padrão do defeito:
-- paid_at às 12:00 de Fortaleza numa data igual à data UTC de created_at. Nesses casos o momento
-- real é o created_at. O lançamento financeiro do pagamento copiou paid_at ao ser criado, então
-- é corrigido junto (só quando ainda tem a mesma data, para não pisar em edição manual).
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
