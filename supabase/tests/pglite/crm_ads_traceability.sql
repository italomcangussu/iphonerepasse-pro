-- Rastreio de venda até o lead de anúncio: resolve_crm_lead_for_sale (e o
-- gatilho que preenche sales.crm_lead_id), o casamento de telefone com e sem
-- o nono dígito, a origem de anúncio herdada por telefone equivalente e o
-- painel de Ads (receita direta antes do legado, conversões reais, venda em
-- outra loja, imagem do criativo). Nada aqui lê o relógio: is_active e
-- active_campaigns, que dependem de now(), não são conferidos.
insert into public.tenants (id, name, is_primary) values (private.primary_tenant_id(), 'iPhone Repasse', true) on conflict do nothing;

insert into public.stores (id, name, city) values ('loja_ad', 'Loja Ads', 'Fortaleza'), ('loja_ad2', 'Outra loja', 'Sobral');

insert into public.customers (id, name, phone, alternative_phone) values
  ('cli_a', 'Ana', '85999990031', null),
  ('cli_b', 'Bia', '11 3333-0000', '85999990032'),
  ('cli_c', 'Caio', '8599990033', null),
  ('cli_f', 'Fabi', '85999990044', null);

-- Leads de anúncio: o gatilho de atribuição cria o grupo (campanha) e a atribuição.
insert into public.crm_leads (id, store_id, phone, name, customer_id, source, source_campaign_id, source_ad_context, first_contact_at, sales_stage, lifetime_value) values
  ('lead_a', 'loja_ad', '+5585999990031', 'Ana', 'cli_a', 'meta_ads', 'camp-15',
   '{"is_from_ad":true,"campaign_title":"Promo 15","thumbnail_url":"https://www.instagram.com/p/abc/","source_url":"https://www.instagram.com/p/abc/","message_id":"00000000-0000-4000-8000-0000000000e1"}',
   '2026-10-01 10:00+00', 'entrada', 0),
  ('lead_b', 'loja_ad', '+5585999990032', 'Bia', null, 'meta_ads', 'camp-15', '{"is_from_ad":true}', '2026-10-02 10:00+00', 'entrada', 0),
  ('lead_c', 'loja_ad', '+5585999990033', 'Caio', null, 'meta_ads', 'camp-15', '{"is_from_ad":true}', '2026-10-03 10:00+00', 'entrada', 0),
  ('lead_d', 'loja_ad', '+5585999990034', 'Davi', null, 'meta_ads', 'camp-15', '{"is_from_ad":true}', '2026-10-04 10:00+00', 'ganho', 700),
  ('lead_e', 'loja_ad', '+5585999990035', 'Edu', null, 'meta_ads', 'camp-15', '{"is_from_ad":true}', '2026-10-05 10:00+00', 'entrada', 0),
  -- Lead de anúncio com o telefone da Fabi sem o nono dígito; o lead da Fabi (com o 9) não veio de anúncio.
  ('lead_g', 'loja_ad', '+558599990044', 'Fabi anúncio', null, 'meta_ads', 'camp-16', '{"is_from_ad":true,"campaign_title":"Promo 16"}', '2026-10-06 10:00+00', 'entrada', 0),
  ('lead_f', 'loja_ad', '+5585999990044', 'Fabi', 'cli_f', null, null, null, '2026-10-07 10:00+00', 'entrada', 0);

-- Cliente cadastrado depois do lead, com o telefone do lead como alternativo (nenhuma venda ainda).
insert into public.crm_leads (id, store_id, phone, name) values ('lead_h', 'loja_ad2', '+5585999990055', 'Hugo');
insert into public.customers (id, name, phone, alternative_phone) values ('cli_h', 'Hugo', '11 4444-0000', '85999990055');

-- O valor gasto do comprador antigo (legado) entra depois: o gatilho de compras recalcula no insert.
update public.crm_leads set lifetime_value = 700 where id = 'lead_d';

insert into public.crm_conversations (id, store_id, lead_id) values ('00000000-0000-4000-8000-0000000000e0', 'loja_ad', 'lead_a');
insert into public.crm_messages (id, conversation_id, lead_id, store_id, direction, sender_type, content, webhook_payload, created_at) values
  ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000e0', 'lead_a', 'loja_ad', 'inbound', 'customer', 'vi o anúncio',
   '{"message":{"content":{"contextInfo":{"externalAdReply":{"thumbnailURL":"https://cdn.example.test/criativo.jpg"}}}}}', '2026-10-01 10:00+00');

insert into public.stock_items (id, type, model, capacity, condition, status, store_id, purchase_price) values
  ('stk_ad', 'iPhone', 'iPhone 15', '128GB', 'Seminovo', 'Vendido', 'loja_ad', 3000);

-- Vendas sem lead informado: o gatilho resolve o lead pelo cliente ou telefone.
insert into public.sales (id, sale_number, customer_id, store_id, total, date) values
  ('venda_a', 9001, 'cli_a', 'loja_ad', 1000, '2026-11-01'),
  ('venda_b', 9002, 'cli_b', 'loja_ad2', 500, '2026-11-02'),
  ('venda_c', 9003, 'cli_c', 'loja_ad', 300, '2026-11-03'),
  ('venda_f', 9004, 'cli_f', 'loja_ad', 200, '2026-11-10');
insert into public.sale_items (id, sale_id, stock_item_id, price) values ('si_ad', 'venda_a', 'stk_ad', 1000);

-- ─── Casamento de telefone brasileiro (com e sem o nono dígito) ─────────────
do $$ begin
  assert public.crm_br_phone_match_key('+55 (85) 99999-0033') = '8599990033', 'celular com 9 perde o 9';
  assert public.crm_br_phone_match_key('8599990033') = '8599990033', 'sem o 9 fica igual';
  assert public.crm_br_phone_match_key('5585999990033') = public.crm_br_phone_match_key('85 9999-0033'), 'as duas formas casam';
  assert public.crm_br_phone_match_key('1133330000') = '1133330000', 'fixo não muda';
  assert public.crm_br_phone_match_key('') is null, 'vazio vira nulo';
end $$;

-- ─── Imagem provável de criativo ────────────────────────────────────────────
do $$ begin
  assert public.crm_ads_is_probable_image_url('https://cdn.example.test/a.jpg'), 'URL https comum é imagem';
  assert not public.crm_ads_is_probable_image_url('https://www.instagram.com/p/abc/'), 'post do Instagram não é imagem';
  assert not public.crm_ads_is_probable_image_url('https://instagram.com/reel/x'), 'reel não é imagem';
  assert not public.crm_ads_is_probable_image_url('https://www.facebook.com/ads/1'), 'página do Facebook não é imagem';
  assert not public.crm_ads_is_probable_image_url('https://wa.me/5585'), 'wa.me não é imagem';
  assert not public.crm_ads_is_probable_image_url('ftp://x/a.jpg'), 'só http(s)';
  assert not coalesce(public.crm_ads_is_probable_image_url(null), false), 'nulo não é imagem';
end $$;

-- ─── Venda → lead ───────────────────────────────────────────────────────────
do $$ begin
  assert (select crm_lead_id from public.sales where id = 'venda_a') = 'lead_a', 'pelo customer_id do lead';
  assert (select crm_lead_id from public.sales where id = 'venda_b') = 'lead_b', 'pelo telefone alternativo, venda em outra loja';
  assert (select crm_lead_id from public.sales where id = 'venda_c') = 'lead_c', 'pelo telefone equivalente sem o nono dígito';
  assert (select crm_lead_id from public.sales where id = 'venda_f') = 'lead_f', 'o lead do próprio cliente vence o de telefone parecido';

  assert public.resolve_crm_lead_for_sale('cli_a', null, 'lead_e') = 'lead_e', 'lead informado sem cliente é aceito';
  assert public.resolve_crm_lead_for_sale('cli_a', 'loja_ad2', 'lead_e') = 'lead_e', 'lead informado de outra loja é aceito';
  assert public.resolve_crm_lead_for_sale('cli_a', null, 'lead_f') = 'lead_a', 'lead informado de outro cliente é trocado pelo certo';
  assert public.resolve_crm_lead_for_sale('cli_h') = 'lead_h', 'pelo telefone alternativo de um lead ainda sem cliente';
  assert public.resolve_crm_lead_for_sale(null) is null, 'sem cliente, sem lead';
  assert public.resolve_crm_lead_for_sale('cli_inexistente') is null, 'cliente inexistente, sem lead';
end $$;

-- ─── Origem de anúncio herdada por telefone equivalente ─────────────────────
do $$
declare v_ctx jsonb := (select source_ad_context from public.crm_leads where id = 'lead_f');
begin
  assert (select source from public.crm_leads where id = 'lead_f') = 'meta_ads', 'lead da venda herda a origem do anúncio';
  assert v_ctx ->> 'backfill_reason' = 'automatic_br_phone_equivalent_sale', 'motivo registrado';
  assert v_ctx ->> 'backfilled_from_lead_id' = 'lead_g', 'de qual lead veio';
  assert v_ctx ->> 'backfill_sale_id' = 'venda_f', 'qual venda disparou';
  assert exists (select 1 from public.crm_meta_ads_attributions where lead_id = 'lead_f'), 'lead da venda ganha atribuição';
end $$;

-- ─── Lead da venda no detalhe do lead ───────────────────────────────────────
do $$
declare v jsonb := public.get_lead_full_data('lead_a') -> 'traceability';
begin
  assert v -> 'ads' ->> 'is_ad_lead' = 'true', 'lead de anúncio';
  assert v -> 'ads' ->> 'campaign_id' = 'camp-15', 'campanha do anúncio';
  assert v -> 'sales' -> 'direct' -> 0 ->> 'id' = 'venda_a', 'venda direta do lead';
end $$;

-- ─── Painel de Ads ──────────────────────────────────────────────────────────
select fab.como('service_role');
do $$
declare
  v jsonb := public.get_crm_ads_dashboard('loja_ad');
  g jsonb;
  v_conv jsonb;
begin
  select x into g from jsonb_array_elements(v -> 'groups') x where x ->> 'auto_name' = 'Promo 15';
  assert g is not null, 'grupo da campanha 15';
  assert (g ->> 'leads')::int = 5, 'cinco leads na campanha';
  assert (g ->> 'real_customers')::int = 2, 'compraram de verdade: a (cliente do lead) e b (telefone alternativo)';
  -- CURRENT BEHAVIOR: venda_c está presa ao lead_c (sales.crm_lead_id) pelo telefone sem o nono
  -- dígito, mas o painel só acha vendas via cliente do lead ou telefone idêntico; o lead_c conta
  -- como comprador de legado (purchase_count) e a venda vai para fallback_revenue.
  assert (g ->> 'customers')::int = 4, 'com os de legado (c e d) são quatro';
  assert (g ->> 'direct_revenue')::numeric = 1500, 'receita das vendas reais (a + b)';
  assert (g ->> 'fallback_revenue')::numeric = 1000, 'legado só de quem não tem venda real (c 300 + d 700)';
  assert (g ->> 'revenue')::numeric = 2500, 'receita total';
  assert (g ->> 'real_conversion_rate')::numeric = 0.4, 'conversão real 2/5';
  assert (g ->> 'assisted_conversion_rate')::numeric = 0.8, 'conversão assistida 4/5';
  assert g ->> 'grade' = 'A', 'nota A';
  assert g ->> 'creative_image_url' = 'https://cdn.example.test/criativo.jpg', 'imagem vem do payload, não do post do Instagram';
  assert g ->> 'creative_source_url' = 'https://www.instagram.com/p/abc/', 'link do post';

  v_conv := g -> 'conversions';
  assert jsonb_array_length(v_conv) = 2, 'uma conversão por venda real';
  assert v_conv -> 0 ->> 'sale_id' = 'venda_b', 'mais recente primeiro';
  assert (select count(*) from jsonb_array_elements(v_conv) c where c ->> 'conversion_source' = 'direct_sale') = 2, 'as duas diretas';
  assert (select c ->> 'sale_store_id' from jsonb_array_elements(v_conv) c where c ->> 'sale_id' = 'venda_b') = 'loja_ad2', 'venda em outra loja conta';
  assert (select c ->> 'customer_name' from jsonb_array_elements(v_conv) c where c ->> 'sale_id' = 'venda_a') = 'Ana', 'nome do cliente';
  assert (select c -> 'product_models' ->> 0 from jsonb_array_elements(v_conv) c where c ->> 'sale_id' = 'venda_a') = 'iPhone 15 128GB', 'aparelho vendido';
end $$;

do $$
declare s jsonb := public.get_crm_ads_dashboard('loja_ad') -> 'summary';
begin
  assert (s ->> 'total_leads')::int = 7, 'leads com atribuição na loja (a–e, g e f)';
  assert (s ->> 'real_customers')::int = 3, 'compradores reais (a, b, f)';
  assert (s ->> 'direct_revenue')::numeric = 1700, 'receita direta da loja';
  assert (s ->> 'fallback_revenue')::numeric = 1000, 'receita de legado';
  assert (s ->> 'total_campaigns')::int = 2, 'duas campanhas';
end $$;

-- Venda do mesmo cliente presa a outro lead conta como venda do cliente.
select fab.dono();
insert into public.sales (id, sale_number, customer_id, crm_lead_id, store_id, total, date) values ('venda_a2', 9005, 'cli_a', 'lead_e', 'loja_ad', 50, '2026-11-20');
select fab.como('service_role');
do $$
declare v_conv jsonb;
begin
  select x -> 'conversions' into v_conv from jsonb_array_elements(public.get_crm_ads_dashboard('loja_ad') -> 'groups') x where x ->> 'auto_name' = 'Promo 15';
  assert (select c ->> 'conversion_source' from jsonb_array_elements(v_conv) c where c ->> 'sale_id' = 'venda_a2' and c ->> 'lead_id' = 'lead_a') = 'customer_id_sale',
    'venda do cliente presa a outro lead: customer_id_sale';
end $$;

-- Loja de outra empresa não abre o painel para quem não é dela.
select fab.como('anon');
select fab.espera_erro($$select public.get_crm_ads_dashboard('loja_ad')$$, 'Loja não encontrada nesta empresa.');

-- ─── O PDV informa o lead da venda (crmLeadId) ──────────────────────────────
select fab.dono();
insert into public.sellers (id, name, store_id) values ('sel_ad', 'Vendedor', 'loja_ad');
insert into public.stock_items (id, type, model, capacity, condition, status, store_id, purchase_price) values
  ('stk_ad2', 'iPhone', 'iPhone 13', '128GB', 'Seminovo', 'Disponível', 'loja_ad', 1500);
select public.pdv_insert_sale_full_payload(jsonb_build_object(
  'id', 'venda_pdv', 'customerId', 'cli_a', 'sellerId', 'sel_ad', 'storeId', 'loja_ad', 'crmLeadId', 'lead_e',
  'total', 2000, 'date', '2026-11-25T12:00:00Z',
  'items', jsonb_build_array(jsonb_build_object('stockItemId', 'stk_ad2', 'price', 2000)),
  'paymentMethods', jsonb_build_array(jsonb_build_object('type', 'Pix', 'amount', 2000, 'account', 'Conta Bancária'))
));
do $$ begin
  assert (select crm_lead_id from public.sales where id = 'venda_pdv') = 'lead_e', 'o lead informado pelo PDV fica na venda';
end $$;

-- ─── Lead apagado solta a venda; funções internas fora do navegador ─────────
delete from public.crm_leads where id = 'lead_c';
do $$ begin
  assert exists (select 1 from public.sales where id = 'venda_c' and crm_lead_id is null), 'apagar o lead solta a venda (on delete set null)';
  assert exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'sales' and indexdef like '%(crm_lead_id)%'), 'índice em sales.crm_lead_id';

  assert not has_function_privilege('authenticated', 'public.resolve_crm_lead_for_sale(text, text, text, boolean)', 'execute'), 'resolve fora do navegador (logado)';
  assert not has_function_privilege('anon', 'public.resolve_crm_lead_for_sale(text, text, text, boolean)', 'execute'), 'resolve fora do navegador (anon)';
  assert not has_function_privilege('authenticated', 'public.sales_set_crm_lead_id()', 'execute'), 'gatilho fora do navegador';
  assert not has_function_privilege('authenticated', 'public.crm_sales_purchase_sync_trigger()', 'execute'), 'gatilho de compras fora do navegador';
  assert not has_function_privilege('anon', 'public.crm_refresh_lead_purchase_metrics(text)', 'execute'), 'métricas fora do anon';
  assert has_function_privilege('service_role', 'public.crm_refresh_lead_purchase_metrics(text)', 'execute'), 'métricas pelo servidor';
end $$;
