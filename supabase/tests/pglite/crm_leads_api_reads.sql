-- O que o crm-leads-api devolve ao n8n: search_leads (lista com contexto do
-- agente) e get_lead_full_data (lead inteiro, só a conversa, a mensagem e a
-- mudança de etapa mais recentes, sem webhook_payload nem segredos do canal),
-- update_lead_memory e os gatilhos que mantêm os campos do agente no lead.
insert into public.tenants (id, name, is_primary) values (private.primary_tenant_id(), 'iPhone Repasse', true) on conflict do nothing;

insert into public.stores (id, name, city) values ('loja_rd', 'Loja RD', 'Fortaleza'), ('loja_rd2', 'Outra', 'Sobral');
insert into public.crm_channels (id, store_id, name, phone_number, provider, api_key, webhook_secret, uaz_admin_token)
  values ('00000000-0000-4000-8000-0000000000c1', 'loja_rd', 'WhatsApp RD', '5585000000000', 'uazapi', 'SEGREDO-API-KEY', 'SEGREDO-WEBHOOK', 'SEGREDO-ADMIN');
insert into public.customers (id, name, phone) values ('cli_rd', 'Maria Cliente', '85999990011');

insert into public.crm_leads (id, store_id, phone, name, first_name, sales_stage, attendance_owner, customer_id,
                              source_channel_id, last_interaction_at, summary_short) values
  ('lead_rd_novo', 'loja_rd', '+5585999990011', 'Maria', 'Maria', 'negociacao', 'ia', 'cli_rd',
   '00000000-0000-4000-8000-0000000000c1', '2026-11-02 10:00+00', 'quer iPhone 15'),
  ('lead_rd_velho', 'loja_rd', '+5585999990012', 'João', 'João', 'entrada', 'humano_loja', null,
   null, '2026-11-01 10:00+00', null),
  ('lead_rd_outra_loja', 'loja_rd2', '+5585999990013', 'Ana', 'Ana', 'negociacao', null, null,
   null, '2026-11-03 10:00+00', null);

insert into public.crm_lead_stage_history (lead_id, from_stage, to_stage, created_at, store_id) values
  ('lead_rd_novo', 'entrada', 'triagem', '2026-11-01 09:00+00', 'loja_rd'),
  ('lead_rd_novo', 'triagem', 'negociacao', '2026-11-02 09:00+00', 'loja_rd');

-- Uma conversa por lead (índice único loja + lead; a loja vem do lead).
insert into public.crm_conversations (id, store_id, lead_id, last_message_at, created_at) values
  ('00000000-0000-4000-8000-0000000000a2', 'loja_rd', 'lead_rd_novo', '2026-11-02 10:00+00', '2026-11-02 08:00+00');

insert into public.crm_messages (conversation_id, lead_id, store_id, direction, sender_type, content, webhook_payload, created_at) values
  ('00000000-0000-4000-8000-0000000000a2', 'lead_rd_novo', 'loja_rd', 'inbound', 'customer', 'oi, tem o 15?', '{"raw":"SEGREDO-PAYLOAD"}', '2026-11-02 09:59+00'),
  ('00000000-0000-4000-8000-0000000000a2', 'lead_rd_novo', 'loja_rd', 'outbound', 'ai', 'Tenho sim!', '{"raw":"SEGREDO-PAYLOAD"}', '2026-11-02 10:00+00');

insert into public.sales (id, customer_id, crm_lead_id, store_id, total, date) values
  ('venda_direta', 'cli_rd', 'lead_rd_novo', 'loja_rd', 5000, '2026-11-05'),
  ('venda_mesmo_cliente', 'cli_rd', 'lead_rd_velho', 'loja_rd', 300, '2026-10-01');

select fab.como('service_role');

-- ─── search_leads ───────────────────────────────────────────────────────────
do $$
declare
  v jsonb := public.search_leads('loja_rd');
  v_first jsonb := v -> 'items' -> 0;
begin
  assert (v ->> 'total')::int = 2, 'só os leads da loja pedida';
  assert v_first ->> 'id' = 'lead_rd_novo', 'mais recente (last_interaction_at) primeiro';
  assert v -> 'items' -> 1 ->> 'id' = 'lead_rd_velho', 'mais antigo depois';
  assert v_first ->> 'attendance_owner' = 'ia', 'expõe quem atende';
  assert v_first ->> 'sales_stage' = 'negociacao', 'expõe a etapa de venda';
  assert v_first ->> 'summary_short' = 'quer iPhone 15', 'expõe o resumo do agente';
  assert v_first ->> 'first_name' = 'Maria', 'expõe o primeiro nome';
  assert v_first ?& array['summary_operational', 'last_message_content', 'last_event_name', 'last_event_at'],
    'expõe os demais campos do agente';
  assert v_first ->> 'customer_name' = 'Maria Cliente', 'traz o nome do cliente';
  assert v_first ->> 'source_channel_name' = 'WhatsApp RD', 'traz o canal de origem';
  assert v_first ->> 'conversation_id' = '00000000-0000-4000-8000-0000000000a2', 'a conversa do lead';
  assert jsonb_array_length(v_first -> 'stage_history') = 1, 'só a última mudança de etapa';
  assert v_first -> 'stage_history' -> 0 ->> 'to_stage' = 'negociacao', 'a última mudança é para negociacao';
  assert jsonb_array_length(v -> 'items' -> 1 -> 'stage_history') = 0, 'sem histórico vira lista vazia';
end $$;

do $$
declare v jsonb;
begin
  v := public.search_leads('loja_rd', '{"sales_stage":"entrada"}');
  assert (v ->> 'total')::int = 1 and v -> 'items' -> 0 ->> 'id' = 'lead_rd_velho', 'filtra por sales_stage';
  v := public.search_leads('loja_rd', '{"search":"85999990011"}');
  assert (v ->> 'total')::int = 1 and v -> 'items' -> 0 ->> 'id' = 'lead_rd_novo', 'busca pelo telefone';
  v := public.search_leads('loja_rd', '{"is_customer":"talvez"}', 1, 0);
  assert (v ->> 'total')::int = 2 and jsonb_array_length(v -> 'items') = 1 and (v ->> 'limit')::int = 1, 'paginação e filtro inválido ignorado';
  assert v -> 'items' -> 0 ->> 'id' = 'lead_rd_novo', 'a primeira página tem o mais recente';
  v := public.search_leads('loja_rd', '{}', 1, 1);
  assert v -> 'items' -> 0 ->> 'id' = 'lead_rd_velho', 'a segunda página tem o mais antigo';
  v := public.search_leads('loja_rd', '{}', 999);
  assert (v ->> 'limit')::int = 200, 'limite máximo de 200';
end $$;

-- ─── get_lead_full_data ─────────────────────────────────────────────────────
do $$
declare
  v jsonb := public.get_lead_full_data('lead_rd_novo');
  v_conv jsonb := v -> 'conversations';
begin
  assert (v ->> 'success')::boolean, 'sucesso';
  assert (select count(*) from jsonb_object_keys(v -> 'lead')) =
         (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'crm_leads'),
    'o lead traz todas as colunas de crm_leads';
  assert jsonb_array_length(v_conv) = 1, 'a conversa do lead';
  assert v_conv -> 0 ->> 'id' = '00000000-0000-4000-8000-0000000000a2', 'é a conversa a2';
  assert jsonb_array_length(v_conv -> 0 -> 'messages') = 1, 'só a mensagem mais recente';
  assert v_conv -> 0 -> 'messages' -> 0 ->> 'content' = 'Tenho sim!', 'a mensagem mais recente';
  assert not (v_conv -> 0 -> 'messages' -> 0 ? 'webhook_payload'), 'mensagem sem webhook_payload';
  assert position('SEGREDO' in v::text) = 0, 'nenhum payload bruto nem segredo do canal na resposta';
  assert jsonb_array_length(v -> 'stage_history') = 1, 'só a última mudança de etapa';
  assert v -> 'stage_history' -> 0 ->> 'to_stage' = 'negociacao', 'a última mudança';
end $$;

-- Rastreio da venda: direta (sales.crm_lead_id) e inferida pelo mesmo cliente.
do $$
declare v jsonb := public.get_lead_full_data('lead_rd_novo') -> 'traceability';
begin
  assert v -> 'customer_link' ->> 'source' = 'explicit_customer_id', 'cliente ligado direto';
  assert v -> 'customer_link' ->> 'confidence' = 'direct', 'confiança direta';
  assert jsonb_array_length(v -> 'sales' -> 'direct') = 1 and v -> 'sales' -> 'direct' -> 0 ->> 'id' = 'venda_direta', 'venda direta';
  assert jsonb_array_length(v -> 'sales' -> 'inferred_by_customer') = 1
     and v -> 'sales' -> 'inferred_by_customer' -> 0 ->> 'id' = 'venda_mesmo_cliente', 'venda inferida pelo cliente';
  assert (v -> 'sales' ->> 'direct_revenue')::numeric = 5000, 'receita direta';
  assert (v -> 'sales' ->> 'inferred_revenue')::numeric = 300, 'receita inferida';
  assert (v -> 'sales' ->> 'purchase_count')::int = 2, 'compras somadas';
  assert v -> 'sales' -> 'last_sale' ->> 'id' = 'venda_direta', 'última venda';
  assert v ? 'ads', 'bloco de anúncios presente';
end $$;

do $$
declare v jsonb;
begin
  v := public.get_lead_full_data('lead_inexistente');
  assert v = '{"success": false, "error": "Lead not found", "lead_id": "lead_inexistente"}'::jsonb, 'lead inexistente';
  v := public.get_lead_full_data('lead_rd_velho');
  assert v -> 'conversations' = '[]'::jsonb and v -> 'stage_history' = '[]'::jsonb, 'sem conversa nem histórico: listas vazias';
  assert v -> 'traceability' -> 'customer_link' ->> 'source' = 'unmatched', 'sem cliente: unmatched';
end $$;

-- ─── update_lead_memory ─────────────────────────────────────────────────────
do $$
declare v jsonb;
begin
  v := public.update_lead_memory('lead_rd_velho', '  quer trocar o 11  ', 'perguntou da troca');
  assert v = '{"lead_id":"lead_rd_velho","summary_short":"quer trocar o 11","summary_operational":"perguntou da troca"}'::jsonb, 'grava os resumos aparados';
  v := public.update_lead_memory('lead_rd_velho', '', null);
  assert v ->> 'summary_short' = 'quer trocar o 11', 'resumo vazio não apaga o anterior';
  assert v ->> 'summary_operational' = 'perguntou da troca', 'resumo nulo não apaga o anterior';
end $$;
select fab.espera_erro($$select public.update_lead_memory('lead_inexistente', 'x')$$, 'Lead not found: lead_inexistente');

-- ─── Acesso: lead só para quem enxerga a loja ───────────────────────────────
do $$ begin
  assert not has_function_privilege('anon', 'public.get_lead_full_data(text)', 'execute'), 'anon não lê lead';
  assert not has_function_privilege('anon', 'public.update_lead_memory(text, text, text)', 'execute'), 'anon não grava memória';
end $$;

create temp table acesso as select fab.usuario('adm-leads@x.com') as adm, fab.usuario('estranho-leads@x.com') as estranho;
grant select on acesso to authenticated, service_role;
insert into public.user_profiles (id, role) select adm, 'admin' from acesso;

select fab.como('authenticated', (select estranho from acesso));
do $$
declare v jsonb := public.get_lead_full_data('lead_rd_novo');
begin
  assert v ->> 'success' = 'false' and v ->> 'error' = 'Lead not found', 'sem acesso à loja: responde como lead inexistente';
  assert v -> 'lead' is null, 'sem acesso à loja: nada do lead vaza';
end $$;
select fab.espera_erro($$select public.update_lead_memory('lead_rd_velho', 'invasão')$$, 'Lead not found: lead_rd_velho');

select fab.como('authenticated', (select adm from acesso));
do $$ begin
  assert public.get_lead_full_data('lead_rd_novo') -> 'lead' ->> 'id' = 'lead_rd_novo', 'admin da empresa lê o lead';
  assert public.update_lead_memory('lead_rd_velho', 'pelo admin') ->> 'summary_short' = 'pelo admin', 'admin da empresa grava a memória';
end $$;
select fab.como('service_role');

-- ─── Campos do agente mantidos por gatilho ──────────────────────────────────
select fab.dono();
insert into public.crm_messages (conversation_id, lead_id, store_id, direction, sender_type, content, created_at) values
  ('00000000-0000-4000-8000-0000000000a2', 'lead_rd_novo', 'loja_rd', 'inbound', 'customer', 'e o preço?', '2026-11-02 11:00+00'),
  ('00000000-0000-4000-8000-0000000000a2', 'lead_rd_novo', 'loja_rd', 'outbound', 'system', 'aviso interno', '2026-11-02 11:01+00');
do $$ begin
  assert (select last_message_content from public.crm_leads where id = 'lead_rd_novo') = 'Tenho sim!',
    'mensagem do cliente ou do sistema não vira last_message_content';
end $$;
insert into public.crm_messages (conversation_id, lead_id, store_id, direction, sender_type, content, created_at) values
  ('00000000-0000-4000-8000-0000000000a2', 'lead_rd_novo', 'loja_rd', 'outbound', 'human', ' R$ 5.000 ', '2026-11-02 11:05+00');
do $$ begin
  assert (select last_message_content from public.crm_leads where id = 'lead_rd_novo') = 'R$ 5.000',
    'resposta da loja vira last_message_content';
end $$;

insert into public.crm_event_log (store_id, event_type, lead_id, created_at) values ('loja_rd', 'proposta_enviada', 'lead_rd_novo', '2026-11-02 11:06+00');
do $$ begin
  assert (select last_event_name from public.crm_leads where id = 'lead_rd_novo') = 'proposta_enviada', 'último evento no lead';
  assert (select last_event_at from public.crm_leads where id = 'lead_rd_novo') = '2026-11-02 11:06+00', 'hora do último evento';
end $$;

-- Etapas de venda aceitas (reserva_pendente incluída) e recusadas.
update public.crm_leads set sales_stage = 'reserva_pendente' where id = 'lead_rd_velho';
select fab.espera_erro($$update public.crm_leads set sales_stage = 'inventada' where id = 'lead_rd_velho'$$, 'chk_crm_leads_sales_stage');
