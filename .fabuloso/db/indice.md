# Mapa do banco — postgres
> Gerado por `fabuloso.mjs db` em 2026-12-10 20:30 UTC · fonte: api supabase (ubuusaiezpyayqgfujbe) · Postgres 17.6 · hash 1df5f2d1edf9
> Última migração aplicada no remoto: 20261210120000 · última local no mapa: 20261210120000
> Detalhe: `tabelas/<schema>.<tabela>.md` (colunas, FKs, índices, políticas, gatilhos) · `funcoes.md` · `relacoes.mmd`. Não introspecte o banco para o que está aqui.

## Alertas (47)
- [info] 71 funções — SECURITY DEFINER executáveis por anon (coluna anon em funcoes.md) — confirme quais RPCs devem ser públicas
- [info] public.admin_agent_audit_log — FK (user_id) → auth.users sem índice
- [info] public.admin_agent_numbers — FK (user_id) → auth.users sem índice
- [info] public.admin_agent_pending_actions — RLS ligado sem políticas — ninguém acessa pela API (ok se for só service_role)
- [info] public.admin_agent_pending_actions — FK (user_id) → auth.users sem índice
- [info] public.ai_turn_events — FK (store_id) → public.stores sem índice
- [info] public.crm_automation_rules — FK (channel_id) → public.crm_channels sem índice
- [info] public.crm_broadcast_recipients — FK (channel_id) → public.crm_channels sem índice
- [info] public.crm_broadcast_recipients — FK (conversation_id) → public.crm_conversations sem índice
- [info] public.crm_broadcast_recipients — FK (lead_id) → public.crm_leads sem índice
- [info] public.crm_broadcasts — FK (channel_id) → public.crm_channels sem índice
- [info] public.crm_broadcasts — FK (store_id) → public.stores sem índice
- … +35 infos em `alertas.md`

## Schema public
| Tabela | Linhas | PK | FK → | RLS | Políticas | Gatilhos | anon/auth |
|---|---|---|---|---|---|---|---|
| account_deletion_requests | 0 | id | auth.users | on | A1 | — | ·/siud |
| admin_agent_audit_log | <10k | id | auth.users | on | S1 | — | siud/siud |
| admin_agent_numbers | 0 | id | auth.users | on | A1 | — | siud/siud |
| admin_agent_pending_actions | 0 | id | auth.users | on | — | — | siud/siud |
| ai_turn_events | 0 | id | crm_conversations, crm_leads, stores, tenants | on | S1 A1 | 2 | siud/siud |
| app_role_permissions | <1k | tenant_id, role, permission_key | tenants | on | S1 I1 U1 D1 A1 | 3 | siud/siud |
| app_user_activity_logs | <1M | id | tenants, auth.users | on | S1 I1 A1 | 2 | siud/siud |
| business_profile | <100 | tenant_id, id | tenants | on | S1 I1 U1 D1 A1 | 2 | siud/siud |
| card_fee_settings | <100 | tenant_id, id | tenants | on | S1 I1 U1 D1 A1 | 3 | siud/siud |
| care_audit_log | <100 | id | tenants | on | S1 A1 | 3 | ·/s |
| care_benefits | 0 | id | tenants | on | S1 I1 U1 D1 A1 | 4 | ·/siud |
| care_condition_rules | <100 | tenant_id, condition | tenants | on | S1 U1 A1 | 4 | ·/siud |
| care_contract_benefits | 0 | id | care_benefits, care_contracts, tenants | on | S1 A1 | 3 | ·/s |
| care_contract_documents | 0 | id | care_contracts, tenants | on | S1 A1 | 3 | ·/s |
| care_contract_inspections | 0 | id | care_contracts, tenants | on | S1 A1 | 3 | ·/s |
| care_contract_installments | 0 | id | care_contracts, tenants, transactions | on | S1 A1 | 3 | ·/s |
| care_contracts | 0 | id | customers, care_model_rules, sales, sale_items, sellers, stock_items, stores, tenants | on | S1 A1 | 4 | ·/s |
| care_model_rule_bonuses | 0 | rule_id, benefit_id | care_benefits, care_model_rules, tenants | on | S1 I1 U1 D1 A1 | 4 | ·/siud |
| care_model_rules | 0 | id | tenants | on | S1 I1 U1 D1 A1 | 4 | ·/siud |
| care_service_requests | 0 | id | care_contracts, tenants | on | S1 A1 | 3 | ·/s |
| care_settings | <100 | tenant_id, id | tenants | on | S1 U1 A1 | 4 | ·/siud |
| care_signature_events | 0 | id | care_contracts, care_contract_documents, care_signature_sessions, tenants | on | S1 A1 | 4 | ·/s |
| care_signature_sessions | 0 | id | care_contracts, care_contract_documents, tenants | on | A1 | 2 | ·/· |
| cost_history | <1k | id | tenants | on | S1 I1 U1 D1 A1 | 2 | siud/siud |
| costs | <1k | id | parts_inventory, stock_items, tenants | on | S1 I1 U1 D1 A1 | 2 | siud/siud |
| creditors | <100 | id | tenants | on | S1 I1 U1 D1 A1 | 3 | siud/siud |
| crm_ai_agent_configs | <100 | id | stores, tenants | on | A2 | 3 | siud/siud |
| crm_ai_agent_invocations | <100 | id | crm_ai_agent_configs, stores, tenants | on | S1 I1 A1 | 2 | siud/siud |
| crm_ai_entry_settings | <100 | id | stores, tenants | on | A2 | 2 | siud/siud |
| crm_attendance_scripts | 0 | id | stores, tenants | on | A2 | 3 | siud/siud |
| crm_auth_handoffs | <100 | id | — | on | A1 | — | siud/siud |
| crm_automation_rules | 0 | id | crm_channels, stores, tenants | on | A2 | 3 | siud/siud |
| crm_broadcast_recipients | 0 | id | crm_broadcasts, crm_channels, crm_conversations, crm_leads, tenants | on | A2 | 2 | siud/siud |
| crm_broadcasts | 0 | id | crm_channels, stores, tenants | on | A2 | 3 | siud/siud |
| crm_channel_store_links | <100 | id | crm_channels, stores, tenants | on | A2 | 3 | siud/siud |
| crm_channels | <100 | id | crm_funnels, tenants | on | A2 | 3 | siud/siud |
| crm_conversations | <10k | id | crm_channels, crm_leads, tenants | on | A2 | 5 | siud/siud |
| crm_custom_fields | 0 | id | stores, tenants | on | A2 | 3 | siud/siud |
| crm_dispatch_runtime | 0 | id | — | on | A1 | 1 | siud/siud |
| crm_event_log | <1M | id | crm_channels, crm_conversations, crm_leads, crm_webhook_subscriptions, tenants | on | A2 | 3 | siud/siud |
| crm_filter_views | 0 | id | tenants, auth.users | on | S1 I1 U1 D1 A1 | 2 | siud/siud |
| crm_follow_up_tracker | 0 | id | crm_leads, tenants | on | A2 | 2 | siud/siud |
| crm_funnel_stages | 0 | id | — | on | S1 I1 U1 D1 | 1 | siud/siud |
| crm_funnels | <100 | id | tenants | on | A2 | 3 | siud/siud |
| crm_instagram_comment_events | 0 | id | crm_channels, crm_conversations, crm_leads, crm_messages, stores, tenants | on | A2 | 3 | siud/siud |
| crm_instagram_media_snapshots | 0 | id | crm_channels, stores, tenants | on | A2 | 3 | siud/siud |
| crm_lead_custom_field_values | 0 | id | crm_custom_fields, crm_leads, stores, tenants | on | A2 | 3 | siud/siud |
| crm_lead_identities | 0 | id | crm_leads, tenants | on | A2 | 3 | siud/siud |
| crm_lead_stage_history | 0 | id | crm_leads, tenants | on | A2 | 3 | siud/siud |
| crm_leads | <10k | id | crm_channels, tenants | on | A2 | 9 ⚡ | siud/siud |
| crm_message_templates | 0 | id | crm_channels, stores, tenants | on | A2 | 3 | siud/siud |
| crm_messages | <100k | id | crm_conversations, crm_leads, auth.users, tenants | on | A2 | 5 | siud/siud |
| crm_meta_ads_attributions | <10k | id | crm_meta_ads_groups, crm_leads, crm_messages, stores, tenants | on | A2 | 2 | siud/siud |
| crm_meta_ads_groups | <100 | id | stores, tenants | on | A2 | 3 | siud/siud |
| crm_public_registration_links | 0 | id | crm_leads, stores, tenants | on | A2 | 3 | siud/siud |
| crm_scheduled_messages | 0 | id | crm_conversations, crm_leads, tenants | on | A2 | 4 | siud/siud |
| crm_settings | <100 | tenant_id, id | tenants | on | S1 I1 U1 D1 A1 | 2 | siud/siud |
| crm_uaz_avatar_jobs | <10k | id | crm_channels, crm_conversations, crm_leads, stores, tenants | on | A1 | 2 | ·/· |
| crm_ui_preferences | 0 | id | tenants | on | A3 | 4 | siud/siud |
| crm_utm_config | 0 | id | crm_channels, stores, tenants | on | A2 | 3 | siud/siud |
| crm_webhook_subscriptions | 0 | id | tenants | on | A2 | 3 | siud/siud |
| customers | <1k | id | tenants | on | S1 I1 U1 D1 A1 | 3 | siud/siud |
| debt_payments | <1k | id | debts, tenants | on | S1 I1 U1 D1 A1 | 4 | siud/siud |
| debts | <1k | id | customers, sales, tenants | on | S1 I1 U1 D1 A1 | 5 | siud/siud |
| device_catalog | <100 | id | auth.users | on | S1 I1 U1 D1 | 1 | siud/siud |
| finance_categories | <100 | id | tenants | on | S1 I1 U1 D1 A1 | 3 | siud/siud |
| lead_state | <100 | lead_id | crm_leads, tenants | on | S1 I1 U1 A1 | 3 | siud/siud |
| parts_inventory | 0 | id | tenants | on | S1 I1 U1 D1 A1 | 3 | siud/siud |
| payable_debt_payments | <100 | id | payable_debts, tenants | on | S1 I1 U1 D1 A1 | 4 | siud/siud |
| payable_debts | <100 | id | creditors, sales, tenants | on | S1 I1 U1 D1 A1 | 6 | siud/siud |
| payment_methods | <10k | id | transactions, stock_reservations, sales, tenants | on | S1 I1 U1 D1 A1 | 2 | siud/siud |
| pdv_quotes | <100 | id | auth.users, customers, stores, tenants | on | S1 I1 U1 D1 A1 | 2 | ·/siud |
| push_subscriptions | <100 | id | stores, tenants, auth.users | on | A2 | 2 | siud/siud |
| reservation_message_settings | <100 | tenant_id, id | tenants | on | S1 A2 | 3 | siud/siud |
| sale_items | <1k | id | sales, stock_items, tenants | on | S1 I1 U1 D1 A1 | 3 | siud/siud |
| sale_trade_in_items | <1k | id | sales, stock_items, tenants | on | S1 I1 U1 D1 A1 | 2 | siud/siud |
| sales | <1k | id | crm_leads, customers, sellers, stores, tenants, stock_items | on | S1 I1 U1 D1 A1 | 7 | siud/siud |
| sellers | <100 | id | auth.users, stores, tenants | on | S1 I1 U1 D1 A1 | 2 | siud/siud |
| simulator_trade_in_adjustments | 0 | id | tenants | on | S1 I1 U1 D1 A1 | 3 | siud/siud |
| simulator_trade_in_values | <100 | id | tenants | on | S1 I1 U1 D1 A1 | 3 | siud/siud |
| stock_items | <1k | id | stores, tenants | on | S1 I1 U1 D1 A1 | 2 | siud/siud |
| stock_reservations | <1k | id | auth.users, transactions, sellers, sales, stock_items, tenants | on | S1 I1 U1 A1 | 3 | siud/siud |
| stores | <100 | id | tenants | on | S1 I1 U1 D1 A1 | 2 | siud/siud |
| tenant_members | 0 | tenant_id, user_id | auth.users, sellers, tenants | on | S1 | 1 | siud/siud |
| tenant_transfers | 0 | id | tenants, auth.users | on | S1 | — | siud/siud |
| tenants | 0 | id | auth.users | on | S1 | — | siud/siud |
| transactions | <10k | id | debt_payments, payable_debt_payments, sellers, sales, tenants | on | S1 I1 U1 D1 A1 | 3 | siud/siud |
| user_access_roles | <100 | user_id | auth.users | on | S2 I1 U1 D1 | 2 | siud/siud |
| user_consents | <100 | id | auth.users | on | S1 I1 U1 | — | ·/siu |
| user_profiles | <100 | id | tenants, auth.users, sellers | on | S1 I1 U1 D1 | 1 | siud/siud |
| warranty_public_tokens | 0 | id | auth.users, sales, tenants | on | S1 I1 U1 D1 A1 | 2 | siud/siud |

## Storage
storage.objects: 18 políticas (S4 I5 U3 D5 A1) → `tabelas/storage.objects.md`

## Funções (220) → `funcoes.md`
private.admin_agent_assert_admin*, private.assert_can_share_members*, private.assert_store_in_active_tenant*, private.assert_tenant_admin*, private.book_stock_sale*, private.care_append_only, private.care_assert_admin, private.care_assert_staff, private.care_audit*, private.care_bonus_touch_rule*, private.care_bump_version, private.care_compute_quote, private.care_condition_from_stock, private.care_contract_guard_snapshot, private.care_document_guard, private.care_events_chain, private.care_is_delinquent, private.care_overdue_cutoff, private.care_touch_updated_at, private.care_try_activate*, private.copy_tenant_rows*, private.crm_can_access_lead*, private.customers_normalize_birth_date, private.ensure_tenant_seller*, private.get_lead_full_data_unchecked*, private.legacy_membership_role*, private.mirror_primary_membership*, private.normalize_birth_day_month, private.primary_tenant_id, private.propagate_primary_membership*, private.reservation_trade_in_item, private.stock_item_is_transferable*, private.stock_sale_prices, private.store_visible*, private.sync_primary_membership*, private.tenant_fill*, private.tenant_global_tables, private.tenant_guard, private.transfer_between_accounts_impl*, add_lead_note*, admin_agent_account_balances*, admin_agent_create_creditor*, admin_agent_create_customer*, admin_agent_create_sale*, admin_agent_create_stock_item*, admin_agent_delete_stock_item*, admin_agent_delete_transaction*, admin_agent_financial_summary*, admin_agent_inventory_summary*, admin_agent_pay_payable_debt*, admin_agent_receive_debt_payment*, admin_agent_register_transaction*, admin_agent_release_reservation*, admin_agent_reserve_stock*, admin_agent_sales_summary*, admin_agent_transfer*, admin_agent_update_customer*, admin_agent_update_stock_item*, admin_agent_update_transaction*, admin_agent_upsert_device_catalog*, admin_agent_upsert_finance_category*, app_operational_role*, app_set_updated_at, bulk_update_leads*, cancel_broadcast*, cancel_sale*, cancel_transaction*, care_cancel_contract*, care_confirm_installment_payment*, care_consume_otp_attempt*, care_contract_dossier*, care_contract_inspections_json*, care_create_contract*, care_dashboard, care_deliver_benefit*, care_open_service_request*, care_open_signature_session*, care_quote_for_sale_item*, care_reactivate_after_inspection*, care_refresh_suspensions*, care_register_document*, care_sign_session*, care_simulate*, care_update_service_request*, care_verify_event_chain*, claim_crm_uaz_avatar_jobs, cleanup_stale_push_subscriptions*, compare_phones, complete_crm_uaz_avatar_job, create_sale_full*, create_tenant*, crm_ad_creative_signature, crm_ad_source_app, crm_ads_is_probable_image_url, crm_after_message_insert, crm_apply_channel_to_conversation*, crm_backfill_sale_ads_origin_from_phone_match*, crm_br_phone_match_key, crm_build_lead_summary_operational, crm_build_lead_summary_short, crm_can_access_store*, crm_default_sales_stage, crm_event_log_sync_lead_last_event*, crm_fanout_event_log*, crm_identity_fallback_phone, crm_jsonb_to_text_array, crm_lead_first_name, crm_lead_purchase_sync_trigger*, crm_leads_sync_enriched_columns*, crm_messages_sync_lead_last_message_content*, crm_refresh_lead_purchase_metrics*, crm_refresh_purchase_metrics_for_customer*, crm_sales_purchase_sync_trigger*, crm_set_default_funnel_fields*, crm_set_updated_at, crm_sync_lead_attendance_from_conversation*, crm_sync_lead_store_to_related_tables, crm_trg_attribute_lead_ad*, crm_ui_preferences_set_updated_at, crm_upsert_ad_attribution*, crm_upsert_lead_by_identity*, crm_upsert_lead_by_identity_rpc*, current_role*, current_store_id*, current_tenant_id*, customer_ids_by_normalized_cpf, delete_debt_cascade*, enqueue_crm_uaz_avatar_job, generate_composite_lead_id, get_broadcast_stats*, get_cashback_summary*, get_crm_ads_dashboard*, get_crm_statistics*, get_lead_custom_values*, get_lead_full_data*, get_lead_state*, get_store_custom_fields*, handle_debt_after_delete*, handle_debt_after_insert*, handle_debt_after_update*, handle_debt_payment_after_delete*, handle_debt_payment_after_insert*, handle_payable_debt_after_delete*, handle_payable_debt_after_insert*, handle_payable_debt_after_update*, handle_payable_debt_payment_after_delete*, handle_payable_debt_payment_after_insert*, handle_payment_method_after_insert*, handle_sale_after_delete_cleanup*, handle_sale_after_insert*, handle_sale_before_delete*, handle_sale_item_after_insert*, handle_transaction_after_delete*, has_app_permission*, increment_unread_count, is_tenant_admin*, is_valid_card_fee_rates, is_valid_link_fee_rates, mark_lead_as_customer*, move_crm_lead_stage*, my_tenant_context*, normalize_phone, pdv_apply_reservation_deposit_payments*, pdv_assert_sale_payload*, pdv_create_sale_financial_side_effects*, pdv_create_sale_trade_in_rows*, pdv_hydrate_sale_json*, pdv_insert_sale_full_payload*, pdv_rebuild_sale_full_payload*, prepare_broadcast_recipients*, preview_campaign_audience*, record_ai_turn_event*, release_stock_reservation*, remove_stock_item_cost*, rename_tenant*, reservation_deposit_account, reservation_payload_deposit_parts, reservation_payload_trade_in, reserve_stock_item*, resolve_crm_default_store_id*, resolve_crm_lead_for_sale*, sales_backfill_ads_origin_from_phone_match*, sales_set_crm_lead_id*, search_crm_messages*, search_leads*, set_active_tenant*, set_lead_custom_field*, sync_crm_campaign_tag_mappings*, tenant_add_member*, tenant_members_list*, tenant_remove_member*, tenant_role*, tenant_share_members*, tenant_shareable_members*, tenant_transfer_catalog*, tenant_transferable_stock*, test_webhook_subscription*, tg_set_card_fee_settings_updated_at, tg_set_creditors_updated_at, tg_set_device_catalog_updated_at, tg_set_finance_categories_updated_at, tg_set_lead_state_updated_at, tg_set_parts_inventory_updated_at, tg_set_payable_debts_updated_at, tg_set_simulator_trade_in_updated_at, tg_set_stock_reservations_updated_at, touch_reservation_message_settings, transfer_between_accounts, transfer_lead_store*, transfer_stock_items*, transfer_store_to_tenant*, trigger_new_lead_avatar*, update_campaign_delivery_metrics*, update_lead_basic_data*, update_lead_funnel*, update_lead_memory*, update_sale_full*, upsert_crm_lead*, upsert_lead_state*, upsert_repasse_commerce_state*
(* = SECURITY DEFINER)

Extensões: pg_cron 1.6.4, pg_stat_statements 1.11, pgcrypto 1.3, supabase_vault 0.3.1, uuid-ossp 1.1

> Legenda: Políticas S/I/U/D/A = SELECT/INSERT/UPDATE/DELETE/ALL · anon/auth = grants s/i/u/d · ⚡ = gatilho com efeito externo (http, fila, notify).
