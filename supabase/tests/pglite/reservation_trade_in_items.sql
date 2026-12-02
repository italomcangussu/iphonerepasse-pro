-- Pré-trade-in estruturado: guarda cada aparelho e soma o valor, sem criar estoque nem lançamento.
insert into public.tenants (id, name, is_primary) values (private.primary_tenant_id(), 'iPhone Repasse', true) on conflict do nothing;
insert into public.stock_items (id, type, model, condition, status)
values ('stk_itens', 'iPhone', 'iPhone 15', 'Seminovo', 'Disponível'),
       ('stk_antiga', 'iPhone', 'iPhone 14', 'Seminovo', 'Disponível');

select public.reserve_stock_item('stk_itens', jsonb_build_object(
  'customerName', 'Ana', 'customerPhone', '88999990000',
  'depositParts', jsonb_build_array(jsonb_build_object('amount', 150, 'method', 'Pix')),
  'tradeIn', jsonb_build_object(
    'description', 'iPhone 11 64GB (R$ 1.400,10) + iPhone XR (R$ 999,90)',
    'value', 1,
    'items', jsonb_build_array(
      jsonb_build_object('model', ' iPhone 11 ', 'capacity', '64GB', 'color', 'Preto', 'value', 1400.10,
        'adjustments', jsonb_build_array(jsonb_build_object('label', 'Tela trocada', 'amount', -200))),
      jsonb_build_object('model', 'iPhone XR', 'value', 999.90)
    )
  )
));

do $$
declare r public.stock_reservations%rowtype;
begin
  select * into r from public.stock_reservations where stock_item_id = 'stk_itens' and status = 'active';
  assert (r.trade_in ->> 'value')::numeric = 2400, 'o valor é a soma dos aparelhos, não o que veio no resumo';
  assert jsonb_array_length(r.trade_in -> 'items') = 2, 'dois aparelhos';
  assert r.trade_in -> 'items' -> 0 = '{"model":"iPhone 11","capacity":"64GB","color":"Preto","value":1400.10,"adjustments":[{"label":"Tela trocada","amount":-200}]}'::jsonb, 'primeiro aparelho: ' || (r.trade_in -> 'items' -> 0)::text;
  assert r.trade_in -> 'items' -> 1 = '{"model":"iPhone XR","value":999.90}'::jsonb, 'campos vazios ficam fora';
  assert (select count(*) from public.stock_items) = 2, 'pré-trade-in não é estoque';
  assert (select count(*) from public.transactions where description like '%Ana%') = 1, 'só o sinal vira lançamento';
end $$;

-- Cancelar a reserva não deixa aparelho nem lançamento da troca.
select public.release_stock_reservation('stk_itens', true);
do $$ begin
  assert (select count(*) from public.stock_items) = 2, 'cancelar não cria aparelho';
  assert (select status from public.stock_items where id = 'stk_itens') = 'Disponível', 'aparelho volta à venda';
  assert (select count(*) from public.transactions where description like '%Ana%') = 2, 'só sinal e estorno';
end $$;

-- Reserva nova sem troca não herda a anterior.
select public.reserve_stock_item('stk_itens', jsonb_build_object('customerName', 'Bia', 'customerPhone', '88999990001'));
do $$ begin
  assert (select trade_in from public.stock_reservations where stock_item_id = 'stk_itens' and status = 'active') is null, 'sem troca';
end $$;

-- Formato antigo continua igual; lista vazia vale como formato antigo.
select public.reserve_stock_item('stk_antiga', jsonb_build_object(
  'customerName', 'Bruno', 'customerPhone', '88999991111',
  'tradeIn', jsonb_build_object('description', 'iPhone 11 64GB', 'value', 1200, 'items', '[]'::jsonb)
));
do $$ begin
  assert (select trade_in from public.stock_reservations where stock_item_id = 'stk_antiga' and status = 'active')
    = '{"description":"iPhone 11 64GB","value":1200}'::jsonb, 'troca antiga intacta';
end $$;

select fab.espera_erro($$select public.reservation_payload_trade_in('{"tradeIn":{"items":[{"value":10}]}}')$$, 'Informe o aparelho da troca.');
select fab.espera_erro($$select public.reservation_payload_trade_in('{"tradeIn":{"items":[{"model":"X","value":-1}]}}')$$, 'Valor da troca invalido.');
