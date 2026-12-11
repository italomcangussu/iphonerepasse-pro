-- Sinal da reserva com as formas do PDV: cartão parcelado com acréscimo e Devedor.
insert into public.tenants (id, name, is_primary) values (private.primary_tenant_id(), 'iPhone Repasse', true) on conflict do nothing;
insert into public.stock_items (id, type, model, condition, status)
values ('stk_card', 'iPhone', 'iPhone 15', 'Seminovo', 'Disponível'),
       ('stk_debt_only', 'iPhone', 'iPhone 14', 'Seminovo', 'Disponível');

-- Devedor primeiro na tela: o banco grava os pagos antes.
select public.reserve_stock_item('stk_card', jsonb_build_object(
  'customerName', 'Bia', 'customerPhone', '88999991111',
  'depositParts', jsonb_build_array(
    jsonb_build_object('amount', 1000, 'method', 'Devedor', 'debtInstallments', 3, 'debtDueDate', '2027-01-10', 'debtNotes', 'resto'),
    jsonb_build_object('amount', 4000, 'method', 'Cartão', 'cardBrand', 'outras', 'installments', 10,
      'customerAmount', 4600, 'feeRate', 13.04, 'feeAmount', 600),
    jsonb_build_object('amount', 200, 'method', 'Cartão Débito', 'customerAmount', 203.81, 'feeRate', 1.87, 'feeAmount', 3.81)
  )
));

do $$
declare r public.stock_reservations%rowtype;
begin
  select * into r from public.stock_reservations where stock_item_id = 'stk_card' and status = 'active';
  assert r.deposit_amount = 4200, 'deposit_amount soma só o que entrou no caixa';
  assert r.deposit_payment_method = 'Cartão', 'forma principal é a do 1º pago';
  assert r.deposit_parts -> 0 ->> 'method' = 'Cartão' and r.deposit_parts -> 2 ->> 'method' = 'Devedor', 'pagos antes do Devedor';
  assert (r.deposit_parts -> 0 ->> 'installments')::int = 10 and r.deposit_parts -> 0 ->> 'cardBrand' = 'outras', 'parcelas e bandeira gravadas';
  assert (r.deposit_parts -> 0 ->> 'customerAmount')::numeric = 4600, 'acréscimo gravado';
  assert (r.deposit_parts -> 1 ->> 'feeAmount')::numeric = 3.81, 'taxa do débito gravada';
  assert r.deposit_parts -> 2 ->> 'transactionId' is null, 'Devedor sem lançamento';
  assert (r.deposit_parts -> 2 ->> 'debtInstallments')::int = 3 and r.deposit_parts -> 2 ->> 'debtDueDate' = '2027-01-10', 'dados da dívida gravados';
  assert r.deposit_transaction_id = r.deposit_parts -> 0 ->> 'transactionId', 'lançamento principal é o do cartão';
  assert (select amount from public.transactions where id = r.deposit_transaction_id) = 4000, 'caixa recebe o líquido do cartão';
  assert (select count(*) from public.transactions where description = 'Adiantamento de reserva - Bia') = 2, 'dois lançamentos (cartão e débito)';
end $$;

-- Editar: trocar o débito por Pix mantém o lançamento do cartão e não apaga nada por causa do Devedor.
select public.reserve_stock_item('stk_card', jsonb_build_object(
  'customerName', 'Bia', 'customerPhone', '88999991111',
  'depositParts', jsonb_build_array(
    jsonb_build_object('amount', 4000, 'method', 'Cartão', 'cardBrand', 'outras', 'installments', 10, 'customerAmount', 4600, 'feeRate', 13.04, 'feeAmount', 600),
    jsonb_build_object('amount', 1000, 'method', 'Devedor')
  )
));

do $$
declare r public.stock_reservations%rowtype;
begin
  select * into r from public.stock_reservations where stock_item_id = 'stk_card' and status = 'active';
  assert r.deposit_amount = 4000, 'total sem o débito removido';
  assert (select count(*) from public.transactions where description = 'Adiantamento de reserva - Bia') = 1, 'lançamento do débito apagado';
end $$;

-- Liberar com devolução estorna só o cartão.
select public.release_stock_reservation('stk_card', true);
do $$
declare r public.stock_reservations%rowtype;
begin
  select * into r from public.stock_reservations where stock_item_id = 'stk_card' order by created_at desc limit 1;
  assert r.status = 'released', 'reserva liberada';
  assert (select count(*) from public.transactions where category = 'Estorno de reserva' and description = 'Estorno de reserva - Bia') = 1, 'um estorno só';
  assert r.deposit_parts -> 1 ->> 'refundTransactionId' is null, 'Devedor sem estorno';
end $$;

-- Só Devedor: reserva sem dinheiro no caixa.
select public.reserve_stock_item('stk_debt_only', jsonb_build_object(
  'customerName', 'Caio', 'customerPhone', '88999992222',
  'depositParts', jsonb_build_array(jsonb_build_object('amount', 3000, 'method', 'Devedor'))
));
do $$
declare r public.stock_reservations%rowtype;
begin
  select * into r from public.stock_reservations where stock_item_id = 'stk_debt_only' and status = 'active';
  assert r.deposit_amount is null, 'sem sinal pago';
  assert r.deposit_transaction_id is null and r.deposit_payment_method is null, 'sem lançamento principal';
  assert (select count(*) from public.transactions where description = 'Adiantamento de reserva - Caio') = 0, 'nada no caixa';
end $$;

-- Parcelas fora da tabela da bandeira são recusadas.
do $$
begin
  perform public.reserve_stock_item('stk_debt_only', jsonb_build_object(
    'customerName', 'Caio', 'customerPhone', '88999992222',
    'depositParts', jsonb_build_array(jsonb_build_object('amount', 100, 'method', 'Cartão', 'cardBrand', 'link', 'installments', 13))
  ));
  assert false, 'link aceita até 12x';
exception when others then
  assert sqlerrm like 'Parcelas do cartao invalidas%', sqlerrm;
end $$;
