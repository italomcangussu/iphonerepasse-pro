-- Paridade do agente de IA: webhook de retomada por canal, configuração de
-- entrada da IA por loja, registro de invocações, remetente ai_inbound e o
-- estado de atendimento do lead acompanhando o status da conversa.
insert into public.tenants (id, name, is_primary) values (private.primary_tenant_id(), 'iPhone Repasse', true) on conflict do nothing;

create temp table u as select fab.usuario('admin-ai@x.com') as admin, fab.usuario('vend-ai@x.com') as vendedora;
grant select on u to authenticated, service_role;

insert into public.stores (id, name, city) values ('loja_ai', 'Loja IA', 'Fortaleza'), ('loja_ai_outra', 'Outra', 'Sobral');
insert into public.sellers (id, name, store_id) values ('sel_ai', 'Vendedora', 'loja_ai_outra');
insert into public.crm_settings (id, value_bool) values ('centralized_service', false)
  on conflict (id, tenant_id) do update set value_bool = false;
insert into public.user_profiles (id, role) select admin, 'admin' from u;
insert into public.user_profiles (id, role, seller_id) select vendedora, 'seller', 'sel_ai' from u;

-- ─── Webhook de retomada por canal (o n8n de cada canal) ────────────────────
insert into public.crm_channels (id, store_id, name, phone_number, provider, ai_resume_webhook_url)
  values ('00000000-0000-4000-8000-0000000000d1', 'loja_ai', 'WhatsApp IA', '5585000000001', 'uazapi', 'https://n8n.example.test/webhook/bia');
do $$ begin
  assert (select ai_resume_webhook_url from public.crm_channels where id = '00000000-0000-4000-8000-0000000000d1')
         = 'https://n8n.example.test/webhook/bia', 'canal guarda o webhook do n8n';
end $$;

-- ─── Configuração de entrada da IA por loja ─────────────────────────────────
insert into public.crm_ai_entry_settings (store_id) values ('loja_ai');
do $$ begin
  assert (select fallback_mode from public.crm_ai_entry_settings where store_id = 'loja_ai') in ('keep_current', 'force_human', 'force_ai'),
    'nasce com um fallback válido';
  assert (select reopen_hours between 1 and 720 from public.crm_ai_entry_settings where store_id = 'loja_ai'), 'reabertura padrão válida';
end $$;
select fab.espera_erro($$update public.crm_ai_entry_settings set fallback_mode = 'talvez' where store_id = 'loja_ai'$$, 'crm_ai_entry_settings_fallback_mode_check');
select fab.espera_erro($$update public.crm_ai_entry_settings set reopen_hours = 0 where store_id = 'loja_ai'$$, 'crm_ai_entry_settings_reopen_hours_check');
select fab.espera_erro($$update public.crm_ai_entry_settings set reopen_hours = 721 where store_id = 'loja_ai'$$, 'crm_ai_entry_settings_reopen_hours_check');

-- ─── Invocações do agente ───────────────────────────────────────────────────
insert into public.crm_ai_agent_invocations (store_id, source, status) values ('loja_ai', 'inbound', 'success');
select fab.espera_erro($$insert into public.crm_ai_agent_invocations (store_id, source, status) values ('loja_ai', 'webhook', 'success')$$, 'crm_ai_agent_invocations_source_check');
select fab.espera_erro($$insert into public.crm_ai_agent_invocations (store_id, source, status) values ('loja_ai', 'inbound', 'talvez')$$, 'crm_ai_agent_invocations_status_check');

-- Só quem atende a loja vê e mexe na configuração e nas invocações.
select fab.como('authenticated', (select admin from u));
select fab.espera_linhas($$select * from public.crm_ai_entry_settings where store_id = 'loja_ai'$$, 1);
select fab.espera_linhas($$select * from public.crm_ai_agent_invocations where store_id = 'loja_ai'$$, 1);
insert into public.crm_ai_agent_invocations (store_id, source, status) values ('loja_ai', 'manual_test', 'failure');

select fab.como('authenticated', (select vendedora from u));
select fab.espera_linhas($$select * from public.crm_ai_entry_settings where store_id = 'loja_ai'$$, 0);
select fab.espera_afetadas($$update public.crm_ai_entry_settings set is_enabled = false where store_id = 'loja_ai'$$, 0);
select fab.espera_linhas($$select * from public.crm_ai_agent_invocations where store_id = 'loja_ai'$$, 0);
select fab.espera_erro($$insert into public.crm_ai_agent_invocations (store_id, source, status) values ('loja_ai', 'inbound', 'success')$$, 'row-level security');
insert into public.crm_ai_entry_settings (store_id) values ('loja_ai_outra');

-- ─── Estado de atendimento do lead segue o status da conversa ───────────────
select fab.dono();
insert into public.crm_leads (id, store_id, phone) values ('lead_ai', 'loja_ai', '+5585999990061');
insert into public.crm_conversations (id, store_id, lead_id, status)
  values ('00000000-0000-4000-8000-0000000000d2', 'loja_ai', 'lead_ai', 'ai_handling');
do $$ begin
  assert (select conversation_status from public.crm_leads where id = 'lead_ai') = 'em_atendimento_ia', 'IA atendendo';
  assert (select attendance_owner from public.crm_leads where id = 'lead_ai') = 'ia', 'dono é a IA';
  assert (select last_agent_type from public.crm_leads where id = 'lead_ai') = 'alana', 'último agente é a IA';
  assert (select human_started_at from public.crm_leads where id = 'lead_ai') is null, 'humano ainda não começou';
end $$;

update public.crm_conversations set status = 'human_handling' where id = '00000000-0000-4000-8000-0000000000d2';
do $$ begin
  assert (select conversation_status from public.crm_leads where id = 'lead_ai') = 'em_atendimento_humano', 'humano assumiu';
  assert (select attendance_owner from public.crm_leads where id = 'lead_ai') = 'humano_loja', 'dono é a loja';
  assert (select last_agent_type from public.crm_leads where id = 'lead_ai') = 'humano', 'último agente é humano';
  assert (select human_started_at is not null and handoff_at is not null from public.crm_leads where id = 'lead_ai'), 'marca o início humano e a passagem';
end $$;

update public.crm_conversations set status = 'closed' where id = '00000000-0000-4000-8000-0000000000d2';
do $$ begin
  assert (select conversation_status from public.crm_leads where id = 'lead_ai') = 'encerrado', 'conversa encerrada';
  assert (select attendance_owner from public.crm_leads where id = 'lead_ai') = 'humano_loja', 'encerrar não troca o dono';
end $$;

select fab.espera_erro($$update public.crm_leads set conversation_status = 'pensando' where id = 'lead_ai'$$, 'chk_crm_leads_conversation_status');
select fab.espera_erro($$update public.crm_leads set attendance_owner = 'robo' where id = 'lead_ai'$$, 'chk_crm_leads_attendance_owner');
update public.crm_leads set conversation_status = 'transferencia_pendente', attendance_owner = 'tecnico_especialista' where id = 'lead_ai';

-- ─── Mensagem da IA vinda pela entrada (ai_inbound) ─────────────────────────
insert into public.crm_messages (conversation_id, lead_id, store_id, direction, sender_type, content)
  values ('00000000-0000-4000-8000-0000000000d2', 'lead_ai', 'loja_ai', 'outbound', 'ai_inbound', 'Oi! Sou a Bia.');
select fab.espera_erro($$insert into public.crm_messages (conversation_id, lead_id, store_id, direction, sender_type, content)
  values ('00000000-0000-4000-8000-0000000000d2', 'lead_ai', 'loja_ai', 'outbound', 'robo', 'x')$$, 'crm_messages_sender_type_check');
