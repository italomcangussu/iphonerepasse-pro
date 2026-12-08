-- lead_state (memória da IA por lead) e estado comercial versionado, como o
-- n8n e o crm-leads-api usam: upsert_lead_state, get_lead_state,
-- upsert_repasse_commerce_state (concorrência otimista) e record_ai_turn_event.
insert into public.tenants (id, name, is_primary) values (private.primary_tenant_id(), 'iPhone Repasse', true) on conflict do nothing;

create temp table u as select fab.usuario('admin-ls@x.com') as admin, fab.usuario('vend-ls@x.com') as estranho;
grant select on u to authenticated, service_role;

-- A vendedora é de outra loja e o atendimento não é centralizado: não enxerga loja_ls.
insert into public.stores (id, name, city) values ('loja_ls', 'Loja LS', 'Fortaleza'), ('loja_ls_outra', 'Outra', 'Sobral');
insert into public.sellers (id, name, store_id) values ('sel_ls', 'Vendedora', 'loja_ls_outra');
insert into public.crm_settings (id, value_bool) values ('centralized_service', false)
  on conflict (id, tenant_id) do update set value_bool = false;
insert into public.user_profiles (id, role) select admin, 'admin' from u;
insert into public.user_profiles (id, role, seller_id) select estranho, 'seller', 'sel_ls' from u;
insert into public.crm_leads (id, store_id, phone) values
  ('lead_ls', 'loja_ls', '+5585999990001'),
  ('lead_ls2', 'loja_ls', '+5585999990002'),
  ('lead_ls_outra', 'loja_ls_outra', '+5585999990003');

-- ─── upsert_lead_state pelo n8n (service_role) ──────────────────────────────
select fab.como('service_role');
select public.upsert_lead_state('lead_ls_outra', '{"desired_model":"iPhone 12"}');

do $$
declare v jsonb;
begin
  v := public.upsert_lead_state('lead_ls', '{"desired_model":"iPhone 13","card_brand":"Visa","interest_type":"compra"}');
  assert v ->> 'desired_model' = 'iPhone 13', 'grava o modelo desejado';
  assert v ->> 'card_brand' = 'visa_master', 'bandeira normalizada para visa_master';
  assert v ->> 'interest_type' = 'comprar', 'intenção normalizada';
  assert (v ->> 'simulation_count')::int = 0, 'simulações começam em 0';
  assert (v ->> 'has_tradein')::boolean = false, 'sem troca por padrão';
  assert (v ->> 'tradein_asked')::boolean = false, 'pergunta da troca ainda não feita';
  assert v -> 'commerce_state' = '{}'::jsonb, 'commerce_state nasce vazio';
  assert v -> 'tradein_assessment' = '{}'::jsonb, 'tradein_assessment nasce vazio';
  assert v -> 'quote_versions' = '[]'::jsonb, 'quote_versions nasce lista vazia';
  assert (v ->> 'state_version')::bigint = 0, 'versão começa em 0';
end $$;

-- Campo de texto ausente ou nulo preserva o anterior; travas só sobem.
do $$
declare v jsonb;
begin
  perform public.upsert_lead_state('lead_ls', '{"tradein_asked":true,"cash_entry_asked":true,"cash_entry_amount":500}');
  v := public.upsert_lead_state('lead_ls', '{"tradein_asked":false,"cash_entry_asked":false,"cash_entry_amount":null,"desired_model":null}');
  assert (v ->> 'tradein_asked')::boolean, 'tradein_asked é trava: não volta a false';
  assert (v ->> 'cash_entry_asked')::boolean, 'cash_entry_asked é trava: não volta a false';
  assert (v ->> 'cash_entry_amount')::numeric = 500, 'entrada nula não apaga a anterior';
  assert v ->> 'desired_model' = 'iPhone 13', 'modelo nulo não apaga o anterior';
  assert v ->> 'card_brand' = 'visa_master', 'campo ausente fica como estava';
end $$;

-- Booleano enviado substitui (inclusive por false).
do $$
declare v jsonb;
begin
  perform public.upsert_lead_state('lead_ls', '{"has_tradein":true}');
  v := public.upsert_lead_state('lead_ls', '{"has_tradein":false}');
  assert (v ->> 'has_tradein')::boolean = false, 'has_tradein enviado substitui';
end $$;

select fab.espera_erro($$select public.upsert_lead_state('lead_ls', '{"simulation_count":4}')$$, 'lead_state_simulation_count_check');
select fab.espera_erro($$select public.upsert_lead_state('lead_ls', '{"tradein_battery_pct":101}')$$, 'lead_state_tradein_battery_pct_check');
select fab.espera_erro($$select public.upsert_lead_state('  ', '{"desired_model":"x"}')$$, 'lead_id is required');

do $$ begin
  assert public.get_lead_state('lead_ls') ->> 'desired_model' = 'iPhone 13', 'get_lead_state devolve o estado';
  assert public.get_lead_state('lead_ls2') is null, 'lead sem estado devolve nulo';
end $$;

-- ─── Estado comercial versionado ────────────────────────────────────────────
do $$
declare v jsonb;
begin
  v := public.upsert_repasse_commerce_state('lead_ls', null, '{"stage":"quote"}', '{"model":"iPhone 11"}', '[{"v":1}]');
  assert (v ->> 'state_version')::bigint = 1, 'primeira escrita sobe para 1';
  assert v -> 'commerce_state' = '{"stage":"quote"}'::jsonb, 'grava o commerce_state';
  assert v -> 'tradein_assessment' = '{"model":"iPhone 11"}'::jsonb, 'grava a avaliação da troca';
  assert v -> 'quote_versions' = '[{"v":1}]'::jsonb, 'grava as cotações';
  assert v ->> 'desired_model' = 'iPhone 13', 'não mexe nos campos do lead_state';

  v := public.upsert_repasse_commerce_state('lead_ls', 1, '{"stage":"reserva"}');
  assert (v ->> 'state_version')::bigint = 2, 'versão esperada certa sobe para 2';
  assert v -> 'quote_versions' = '[]'::jsonb, 'sem cotações volta a lista vazia';
end $$;

select fab.espera_erro($$select public.upsert_repasse_commerce_state('lead_ls', 1, '{}')$$, 'stale commerce state version: expected 1, current 2');

do $$
declare v jsonb;
begin
  v := public.upsert_repasse_commerce_state('lead_ls2', 0, '{"stage":"novo"}');
  assert (v ->> 'state_version')::bigint = 1, 'lead sem estado nasce na versão 0 e aceita expected 0';
end $$;

-- ─── Telemetria de turno ────────────────────────────────────────────────────
do $$
declare v jsonb;
begin
  v := public.record_ai_turn_event('turn-1', 'lead_ls', null, ' simulate ', 'ok', 1200, '{"router":300}', '{"model":"x"}');
  assert v ->> 'store_id' = 'loja_ls', 'loja vem do lead';
  assert v ->> 'action' = 'simulate', 'ação sem espaços';
  v := public.record_ai_turn_event('turn-1', 'lead_ls', null, 'simulate', 'erro', 900);
  assert v ->> 'outcome' = 'erro', 'mesmo turno e ação atualiza o evento';
  assert (select count(*) from public.ai_turn_events where turn_id = 'turn-1') = 1, 'um evento por turno e ação';
  assert (select duration_ms from public.ai_turn_events where turn_id = 'turn-1') = 900, 'duração atualizada';
end $$;

select fab.espera_erro($$select public.record_ai_turn_event('turn-2', 'lead_inexistente', null, 'reply')$$, 'lead not found');
select fab.espera_erro($$select public.record_ai_turn_event('turn-3', 'lead_ls', null, 'reply', null, -1)$$, 'ai_turn_events_duration_ms_check');

-- ─── Escopo por loja (RLS e checagem nas funções) ───────────────────────────
-- upsert_lead_state e get_lead_state são só do servidor (n8n via crm-leads-api).
select fab.como('authenticated', (select admin from u));
select fab.espera_erro($$select public.upsert_lead_state('lead_ls', '{"desired_model":"x"}')$$, 'permission denied for function upsert_lead_state');
select fab.espera_erro($$select public.get_lead_state('lead_ls')$$, 'permission denied for function get_lead_state');
select fab.espera_linhas('select * from public.lead_state', 3);

select fab.como('authenticated', (select estranho from u));
select fab.espera_linhas($$select * from public.lead_state where lead_id <> 'lead_ls_outra'$$, 0);
select fab.espera_linhas($$select * from public.lead_state where lead_id = 'lead_ls_outra'$$, 1);
select fab.espera_afetadas($$update public.lead_state set desired_model = 'x' where lead_id <> 'lead_ls_outra'$$, 0);
select fab.espera_erro($$select public.upsert_repasse_commerce_state('lead_ls', null, '{}')$$, 'lead not found or access denied');
select fab.espera_erro($$select public.record_ai_turn_event('turn-4', 'lead_ls', null, 'reply')$$, 'lead not found or access denied');

select fab.como('anon');
select fab.espera_erro($$select public.upsert_repasse_commerce_state('lead_ls', null, '{}')$$, 'lead not found or access denied');
select fab.espera_erro($$select public.record_ai_turn_event('turn-5', 'lead_ls', null, 'reply')$$, 'lead not found or access denied');

-- ─── Lead apagado leva o estado e a telemetria junto ────────────────────────
select fab.dono();
delete from public.crm_leads where id = 'lead_ls';
select fab.espera_linhas($$select * from public.lead_state where lead_id = 'lead_ls'$$, 0);
select fab.espera_linhas($$select * from public.ai_turn_events where lead_id = 'lead_ls'$$, 0);

-- O n8n busca estados pelo aparelho escolhido.
do $$ begin
  assert exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'lead_state'
                 and indexdef like '%(stock_item_id)%'), 'índice em lead_state.stock_item_id';
end $$;
