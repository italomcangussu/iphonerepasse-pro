# Uso do banco pelo código
> Gerado por `fabuloso.mjs react`; não edite. Front = app; edge = supabase/functions. Schema, RLS e gatilhos → `indice.md` e `tabelas/`.

## Tabelas (67)
| Tabela | Operações | Front (arquivos) | Edge (arquivos) | Telas |
|---|---|---|---|---|
| account_deletion_requests | select, insert, update | 0 | 2 | 0 |
| admin_agent_audit_log | select, insert | 1 | 1 | 2 |
| admin_agent_numbers | select, insert, update, delete | 1 | 1 | 2 |
| ai_turn_events | select | 1 | 0 | 3 |
| app_role_permissions | select, upsert | 1 | 0 | 0 |
| app_user_activity_logs | select, insert | 2 | 1 | 10 |
| business_profile | select, upsert | 3 | 2 | 0 |
| card_fee_settings | select, upsert | 3 | 1 | 0 |
| care_benefits | select, insert, update | 1 | 0 | 1 |
| care_condition_rules | select, update | 1 | 0 | 1 |
| care_contract_documents | select, update | 0 | 3 | 0 |
| care_contracts | select | 1 | 1 | 3 |
| care_model_rule_bonuses | select, insert, delete | 1 | 0 | 1 |
| care_model_rules | select, insert, update | 1 | 0 | 1 |
| care_service_requests | select | 1 | 0 | 1 |
| care_settings | select, update | 1 | 1 | 1 |
| care_signature_events | select, insert | 0 | 2 | 0 |
| care_signature_sessions | select, update | 0 | 1 | 0 |
| cost_history | select, insert, update | 3 | 0 | 0 |
| costs | select, insert, delete | 3 | 0 | 0 |
| creditors | select, insert, update, delete | 3 | 0 | 0 |
| crm_ai_agent_configs | select, insert, update, delete | 1 | 2 | 2 |
| crm_ai_agent_invocations | select, insert | 1 | 2 | 2 |
| crm_ai_entry_settings | select, upsert | 4 | 2 | 3 |
| crm_auth_handoffs | select, insert, update | 0 | 1 | 0 |
| crm_broadcast_recipients | select, insert, update | 1 | 1 | 1 |
| crm_broadcasts | select, insert, update | 1 | 1 | 1 |
| crm_channels | select, insert, update, delete | 3 | 18 | 8 |
| crm_conversations | select, insert, update | 2 | 16 | 3 |
| crm_custom_fields | select | 0 | 1 | 0 |
| crm_event_log | select, insert, update | 0 | 5 | 0 |
| crm_filter_views | select, insert, delete | 1 | 0 | 3 |
| crm_funnel_stages | select | 2 | 0 | 6 |
| crm_funnels | select | 1 | 0 | 3 |
| crm_instagram_comment_events | select | 1 | 0 | 2 |
| crm_lead_identities | upsert | 0 | 1 | 0 |
| crm_leads | select, update, delete | 2 | 16 | 4 |
| crm_messages | select, insert, update, delete | 2 | 11 | 3 |
| crm_public_registration_links | select, update | 0 | 1 | 0 |
| crm_scheduled_messages | select, insert, update | 0 | 2 | 0 |
| crm_webhook_subscriptions | select, update | 0 | 1 | 0 |
| customers | select, insert, update, delete | 3 | 3 | 0 |
| debt_payments | select, insert, delete | 2 | 0 | 0 |
| debts | select, insert, update | 2 | 1 | 0 |
| device_catalog | select, insert, update, delete | 4 | 1 | 1 |
| finance_categories | select, insert, update, delete | 3 | 1 | 0 |
| lead_state | select, delete | 1 | 2 | 3 |
| parts_inventory | select, insert, update, delete | 3 | 0 | 0 |
| payable_debt_payments | select, insert, delete | 3 | 0 | 0 |
| payable_debts | select, insert, update, delete | 3 | 1 | 0 |
| pdv_quotes | select, insert, update | 1 | 0 | 2 |
| push_subscriptions | select, update, upsert | 0 | 4 | 0 |
| reservation_message_settings | select, upsert | 3 | 0 | 0 |
| sale_items | select | 0 | 1 | 0 |
| sales | select, update | 3 | 4 | 1 |
| sellers | select, insert, update, delete | 4 | 6 | 2 |
| simulator_trade_in_adjustments | select, update, upsert, delete | 3 | 1 | 0 |
| simulator_trade_in_values | select, update, upsert, delete | 3 | 1 | 0 |
| stock_items | select, insert, update, delete | 3 | 3 | 0 |
| stock_reservations | select, update | 2 | 1 | 0 |
| stores | select, insert, update, delete | 3 | 0 | 0 |
| tenant_members | select, insert, update | 0 | 2 | 0 |
| transactions | select, insert, update | 2 | 1 | 0 |
| user_access_roles | select, update, upsert | 3 | 4 | 4 |
| user_consents | select, update, upsert | 1 | 1 | 2 |
| user_profiles | select, insert, update | 2 | 7 | 2 |
| warranty_public_tokens | select, update | 0 | 1 | 0 |

### account_deletion_requests
- select [edge]: supabase/functions/user-account-delete/index.ts:33, supabase/functions/user-account-delete/index.ts:59, supabase/functions/user-data-export/index.ts:77
- insert [edge]: supabase/functions/user-account-delete/index.ts:78
- update [edge]: supabase/functions/user-account-delete/index.ts:43

### admin_agent_audit_log
- select: services/crm/adminAgentApi.ts:54
- insert [edge]: supabase/functions/_shared/admin_agent/runner.ts:93
- telas: /admin-agent, /crm/admin-agent

### admin_agent_numbers
- select: services/crm/adminAgentApi.ts:51
- select [edge]: supabase/functions/_shared/admin_agent/identity.ts:24
- insert: services/crm/adminAgentApi.ts:74
- update: services/crm/adminAgentApi.ts:85
- delete: services/crm/adminAgentApi.ts:92
- telas: /admin-agent, /crm/admin-agent

### ai_turn_events
- select: services/crm/conversationsApi.ts:55
- telas: /, /conversations/:conversationId, /crm/conversations

### app_role_permissions
- select: contexts/PermissionsContext.tsx:80
- upsert: contexts/PermissionsContext.tsx:133

### app_user_activity_logs
- select: services/settingsApi.ts:50
- select [edge]: supabase/functions/user-data-export/index.ts:57
- insert: services/telemetry.ts:72
- telas: /debtors, /in-use, /inventory, /payable-debts, /pdv, /pdv/nova-venda, /settings, /warranties, /warranties/:cpf, /warranty/:token

### business_profile
- select: services/data/dataLoaders.ts:73, services/dataContext.tsx:518
- select [edge]: supabase/functions/_shared/care/repository.ts:111, supabase/functions/warranty-public/index.ts:99
- upsert: services/data/actions/settingsActions.ts:26

### card_fee_settings
- select: services/data/dataLoaders.ts:74, services/dataContext.tsx:519
- select [edge]: supabase/functions/crm-simulator-quote/index.ts:440
- upsert: services/data/actions/settingsActions.ts:65

### care_benefits
- select: services/careApi.ts:222
- insert: services/careApi.ts:228
- update: services/careApi.ts:227
- telas: /care

### care_condition_rules
- select: services/careApi.ts:189
- update: services/careApi.ts:194
- telas: /care

### care_contract_documents
- select [edge]: supabase/functions/_shared/care/repository.ts:41, supabase/functions/care-contract/index.ts:56, supabase/functions/care-sign-public/index.ts:356
- update [edge]: supabase/functions/_shared/care/repository.ts:265

### care_contracts
- select: services/careApi.ts:148, services/careApi.ts:79, services/careApi.ts:83
- select [edge]: supabase/functions/_shared/care/repository.ts:31
- telas: /care, /pdv, /pdv/nova-venda

### care_model_rule_bonuses
- select: services/careApi.ts:198
- insert: services/careApi.ts:216
- delete: services/careApi.ts:214
- telas: /care

### care_model_rules
- select: services/careApi.ts:198
- insert: services/careApi.ts:212
- update: services/careApi.ts:211
- telas: /care

### care_service_requests
- select: services/careApi.ts:148
- telas: /care

### care_settings
- select: services/careApi.ts:232
- select [edge]: supabase/functions/_shared/care/repository.ts:54
- update: services/careApi.ts:235
- telas: /care

### care_signature_events
- select [edge]: supabase/functions/_shared/care/repository.ts:179, supabase/functions/care-sign-public/index.ts:108
- insert [edge]: supabase/functions/_shared/care/repository.ts:59

### care_signature_sessions
- select [edge]: supabase/functions/care-sign-public/index.ts:60
- update [edge]: supabase/functions/care-sign-public/index.ts:177, supabase/functions/care-sign-public/index.ts:225, supabase/functions/care-sign-public/index.ts:272, supabase/functions/care-sign-public/index.ts:81

### cost_history
- select: services/data/actions/partsActions.ts:51, services/data/dataLoaders.ts:125, services/dataContext.tsx:541
- insert: services/data/actions/partsActions.ts:42
- update: services/data/actions/partsActions.ts:37

### costs
- select: services/data/actions/partsActions.ts:225, services/data/actions/partsActions.ts:70, services/data/dataLoaders.ts:82, services/dataContext.tsx:1336, services/dataContext.tsx:2307, services/dataContext.tsx:533
- insert: services/data/actions/partsActions.ts:198, services/data/actions/partsActions.ts:61, services/dataContext.tsx:1328
- delete: services/data/actions/partsActions.ts:218

### creditors
- select: services/data/dataLoaders.ts:128, services/dataContext.tsx:544
- insert: services/data/actions/payablesActions.ts:62
- update: services/data/actions/payablesActions.ts:83
- delete: services/data/actions/payablesActions.ts:92

### crm_ai_agent_configs
- select: services/crm/aiSettingsApi.ts:74
- select [edge]: supabase/functions/crm-ai-agent-test-endpoint/index.ts:40, supabase/functions/crm-ai-inbound/index.ts:238
- insert: services/crm/aiSettingsApi.ts:104
- update: services/crm/aiSettingsApi.ts:100
- update [edge]: supabase/functions/crm-ai-agent-test-endpoint/index.ts:93, supabase/functions/crm-ai-inbound/index.ts:369
- delete: services/crm/aiSettingsApi.ts:107
- telas: /ai-settings, /crm/ai-settings

### crm_ai_agent_invocations
- select: services/crm/aiSettingsApi.ts:85
- insert [edge]: supabase/functions/crm-ai-agent-test-endpoint/index.ts:79, supabase/functions/crm-ai-inbound/index.ts:377
- telas: /ai-settings, /crm/ai-settings

### crm_ai_entry_settings
- select: services/crm/channelsApi.ts:71, services/data/dataLoaders.ts:76, services/dataContext.tsx:521
- select [edge]: supabase/functions/_shared/crm_ai_entry_engine.ts:58, supabase/functions/_shared/crm_ai_routing.ts:73
- upsert: services/crm/channelsApi.ts:141, services/data/actions/settingsActions.ts:40
- telas: /crm/channels, /crm/settings, /settings

### crm_auth_handoffs
- select [edge]: supabase/functions/crm-auth-handoff/index.ts:124
- insert [edge]: supabase/functions/crm-auth-handoff/index.ts:85
- update [edge]: supabase/functions/crm-auth-handoff/index.ts:135

### crm_broadcast_recipients
- select: services/crm/campaignsApi.ts:28
- select [edge]: supabase/functions/crm-broadcast-worker/index.ts:155, supabase/functions/crm-broadcast-worker/index.ts:290, supabase/functions/crm-broadcast-worker/index.ts:72
- insert [edge]: supabase/functions/crm-broadcast-worker/index.ts:141
- update [edge]: supabase/functions/crm-broadcast-worker/index.ts:250, supabase/functions/crm-broadcast-worker/index.ts:280
- telas: /marketing

### crm_broadcasts
- select: services/crm/campaignsApi.ts:20
- select [edge]: supabase/functions/crm-broadcast-worker/index.ts:38
- insert: services/crm/campaignsApi.ts:52
- update [edge]: supabase/functions/crm-broadcast-worker/index.ts:111, supabase/functions/crm-broadcast-worker/index.ts:118, supabase/functions/crm-broadcast-worker/index.ts:146, supabase/functions/crm-broadcast-worker/index.ts:163, supabase/functions/crm-broadcast-worker/index.ts:297, supabase/functions/crm-broadcast-worker/index.ts:60, supabase/functions/crm-broadcast-worker/index.ts:67, supabase/functions/crm-broadcast-worker/index.ts:82
- telas: /marketing

### crm_channels
- select: services/crm/aiSettingsApi.ts:79, services/crm/channelsApi.ts:60, services/crm/channelsApi.ts:94, services/crm/conversationsApi.ts:28
- select [edge]: supabase/functions/_shared/care/whatsapp.ts:20, supabase/functions/_shared/care/whatsapp.ts:32, supabase/functions/_shared/crm_ai_inbound_dispatch.ts:246, supabase/functions/_shared/crm_ai_routing.ts:68, supabase/functions/_shared/uazAvatarJobs.ts:88, supabase/functions/care-contract/index.ts:98, supabase/functions/crm-broadcast-worker/index.ts:211, supabase/functions/crm-conversation-handoff/index.ts:120, supabase/functions/crm-instagram-webhook-receiver/index.ts:125, supabase/functions/crm-instagram-webhook-receiver/index.ts:139, supabase/functions/crm-scheduled-messages-worker/index.ts:118, supabase/functions/crm-send-message/index.ts:364 +9
- insert: services/crm/channelsApi.ts:254
- update: services/crm/channelsApi.ts:252, services/crm/channelsApi.ts:259
- update [edge]: supabase/functions/crm-uaz-instance-admin/index.ts:143, supabase/functions/crm-uaz-webhook-receiver/status_events.ts:34
- delete: services/crm/channelsApi.ts:266
- telas: /, /ai-settings, /conversations/:conversationId, /crm/ai-settings, /crm/channels, /crm/conversations, /crm/settings, /settings

### crm_conversations
- select: hooks/useCRMUnreadCount.ts:5, services/crm/conversationsApi.ts:154, services/crm/conversationsApi.ts:34
- select [edge]: supabase/functions/_shared/crm_ai_entry_engine.ts:67, supabase/functions/_shared/crm_ai_inbound_dispatch.ts:241, supabase/functions/_shared/crm_ai_routing.ts:87, supabase/functions/crm-ai-inbound/index.ts:153, supabase/functions/crm-broadcast-worker/index.ts:179, supabase/functions/crm-conversation-handoff/index.ts:100, supabase/functions/crm-delete-conversation/index.ts:41, supabase/functions/crm-delete-conversation/index.ts:52, supabase/functions/crm-instagram-webhook-receiver/index.ts:283, supabase/functions/crm-scheduled-messages-worker/index.ts:76, supabase/functions/crm-send-message/index.ts:321, supabase/functions/crm-send-message/index.ts:398 +5
- insert: services/crm/conversationsApi.ts:166
- insert [edge]: supabase/functions/crm-broadcast-worker/index.ts:191, supabase/functions/crm-instagram-webhook-receiver/index.ts:295, supabase/functions/crm-scheduled-messages-worker/index.ts:88, supabase/functions/crm-send-message/index.ts:413, supabase/functions/crm-uaz-webhook-receiver/index.ts:637
- update: services/crm/conversationsApi.ts:120, services/crm/conversationsApi.ts:76
- update [edge]: supabase/functions/_shared/crm_ai_entry_engine.ts:97, supabase/functions/_shared/crm_ai_routing.ts:146, supabase/functions/care-contract/index.ts:141, supabase/functions/crm-ai-inbound/index.ts:357, supabase/functions/crm-ai-inbound/index.ts:55, supabase/functions/crm-conversation-handoff/index.ts:202, supabase/functions/crm-conversation-handoff/index.ts:341, supabase/functions/crm-uaz-webhook-receiver/index.ts:680, supabase/functions/crm-uaz-webhook-receiver/index.ts:821, supabase/functions/crm-uaz-webhook-receiver/index.ts:928, supabase/functions/send-receipt-whatsapp/index.ts:211, supabase/functions/send-reservation-whatsapp/index.ts:149
- telas: /, /conversations/:conversationId, /crm/conversations

### crm_custom_fields
- select [edge]: supabase/functions/lead-form-public/index.ts:117, supabase/functions/lead-form-public/index.ts:56

### crm_event_log
- select [edge]: supabase/functions/_shared/crm_ai_inbound_dispatch.ts:274, supabase/functions/crm-event-publisher/index.ts:45
- insert [edge]: supabase/functions/_shared/best_effort_event_log.ts:24, supabase/functions/_shared/crm.ts:145, supabase/functions/crm-n8n-api/index.ts:96
- update [edge]: supabase/functions/crm-event-publisher/index.ts:118, supabase/functions/crm-event-publisher/index.ts:147

### crm_filter_views
- select: services/crm/conversationsApi.ts:174
- insert: services/crm/conversationsApi.ts:179
- delete: services/crm/conversationsApi.ts:182
- telas: /, /conversations/:conversationId, /crm/conversations

### crm_funnel_stages
- select: services/crm/channelsApi.ts:111, services/crm/leadsAdminApi.ts:32
- telas: /crm/channels, /crm/leads, /crm/settings, /leads, /leads/:leadId, /settings

### crm_funnels
- select: services/crm/channelsApi.ts:104
- telas: /crm/channels, /crm/settings, /settings

### crm_instagram_comment_events
- select: pages/crm/CommentsPage.tsx:128
- telas: /comments, /crm/comments

### crm_lead_identities
- upsert [edge]: supabase/functions/crm-instagram-webhook-receiver/index.ts:268

### crm_leads
- select: services/crm/campaignsApi.ts:35
- select [edge]: supabase/functions/_shared/crm_ai_entry_engine.ts:78, supabase/functions/_shared/crm_ai_inbound_dispatch.ts:325, supabase/functions/_shared/uazLeadAvatar.ts:329, supabase/functions/crm-ai-inbound/index.ts:153, supabase/functions/crm-broadcast-worker/index.ts:96, supabase/functions/crm-conversation-handoff/index.ts:137, supabase/functions/crm-delete-conversation/index.ts:94, supabase/functions/crm-n8n-api/index.ts:194, supabase/functions/crm-n8n-api/index.ts:28, supabase/functions/crm-scheduled-messages-worker/index.ts:106, supabase/functions/crm-send-message/index.ts:342, supabase/functions/crm-uaz-message-action/index.ts:89 +1
- update: services/crm/conversationsApi.ts:124
- update [edge]: supabase/functions/_shared/crm_ai_routing.ts:155, supabase/functions/_shared/uazLeadAvatar.ts:361, supabase/functions/_shared/uazLeadAvatar.ts:387, supabase/functions/_shared/uazLeadAvatar.ts:432, supabase/functions/_shared/uazLeadAvatar.ts:471, supabase/functions/crm-ai-inbound/index.ts:276, supabase/functions/crm-ai-inbound/index.ts:59, supabase/functions/crm-conversation-handoff/index.ts:213, supabase/functions/crm-uaz-webhook-receiver/index.ts:842, supabase/functions/lead-form-public/index.ts:105, supabase/functions/send-receipt-whatsapp/index.ts:216, supabase/functions/send-reservation-whatsapp/index.ts:154
- delete [edge]: supabase/functions/crm-delete-conversation/index.ts:105
- telas: /, /conversations/:conversationId, /crm/conversations, /marketing

### crm_messages
- select: hooks/useMessagesPagination.ts:111, hooks/useMessagesPagination.ts:146, hooks/useMessagesPagination.ts:77, services/crm/conversationsApi.ts:41, services/crm/conversationsApi.ts:67
- select [edge]: supabase/functions/_shared/crm_ai_inbound_dispatch.ts:149, supabase/functions/_shared/crm_ai_inbound_dispatch.ts:80, supabase/functions/crm-admin-agent/index.ts:90, supabase/functions/crm-conversation-handoff/index.ts:143, supabase/functions/crm-uaz-media-download/index.ts:63, supabase/functions/crm-uaz-webhook-receiver/index.ts:789, supabase/functions/crm-uaz-webhook-receiver/status_events.ts:141
- insert [edge]: supabase/functions/crm-broadcast-worker/index.ts:226, supabase/functions/crm-instagram-webhook-receiver/index.ts:362, supabase/functions/crm-scheduled-messages-worker/index.ts:138, supabase/functions/crm-send-message/index.ts:491, supabase/functions/crm-uaz-webhook-receiver/index.ts:754
- update: services/crm/conversationsApi.ts:106, services/crm/conversationsApi.ts:77
- update [edge]: supabase/functions/crm-send-message/index.ts:542, supabase/functions/crm-send-message/index.ts:575, supabase/functions/crm-uaz-media-download/index.ts:192, supabase/functions/crm-uaz-webhook-receiver/index.ts:297, supabase/functions/crm-uaz-webhook-receiver/index.ts:899, supabase/functions/crm-uaz-webhook-receiver/status_events.ts:161
- delete [edge]: supabase/functions/crm-delete-conversation/index.ts:66, supabase/functions/crm-delete-conversation/index.ts:76
- telas: /, /conversations/:conversationId, /crm/conversations

### crm_public_registration_links
- select [edge]: supabase/functions/lead-form-public/index.ts:38, supabase/functions/lead-form-public/index.ts:80
- update [edge]: supabase/functions/lead-form-public/index.ts:144

### crm_scheduled_messages
- select [edge]: supabase/functions/crm-scheduled-messages-worker/index.ts:50
- insert [edge]: supabase/functions/crm-n8n-api/index.ts:203
- update [edge]: supabase/functions/crm-scheduled-messages-worker/index.ts:160, supabase/functions/crm-scheduled-messages-worker/index.ts:23

### crm_webhook_subscriptions
- select [edge]: supabase/functions/crm-event-publisher/index.ts:65
- update [edge]: supabase/functions/crm-event-publisher/index.ts:130, supabase/functions/crm-event-publisher/index.ts:157, supabase/functions/crm-event-publisher/index.ts:170

### customers
- select: services/data/actions/customerActions.ts:82, services/data/dataLoaders.ts:80, services/dataContext.tsx:525
- select [edge]: supabase/functions/_shared/admin_agent/operations.ts:220, supabase/functions/_shared/admin_agent/operations.ts:429, supabase/functions/_shared/admin_agent/operations.ts:516, supabase/functions/_shared/admin_agent/operations.ts:625, supabase/functions/_shared/admin_agent/operations.ts:634, supabase/functions/_shared/admin_agent/operations.ts:933, supabase/functions/warranty-link-create/index.ts:98, supabase/functions/warranty-public/index.ts:156, supabase/functions/warranty-public/index.ts:229
- insert: services/data/actions/customerActions.ts:105, services/data/actions/customerActions.ts:44
- update: services/data/actions/customerActions.ts:62
- delete: services/data/actions/customerActions.ts:73

### debt_payments
- select: services/data/dataLoaders.ts:121, services/dataContext.tsx:1184, services/dataContext.tsx:531
- insert: services/dataContext.tsx:1671
- delete: services/dataContext.tsx:1718

### debts
- select: services/data/dataLoaders.ts:118, services/dataContext.tsx:1150, services/dataContext.tsx:1251, services/dataContext.tsx:1690, services/dataContext.tsx:1728, services/dataContext.tsx:2000, services/dataContext.tsx:528
- select [edge]: supabase/functions/_shared/admin_agent/operations.ts:233, supabase/functions/_shared/admin_agent/operations.ts:416, supabase/functions/_shared/admin_agent/operations.ts:526, supabase/functions/_shared/admin_agent/operations.ts:922
- insert: services/dataContext.tsx:1546
- update: services/dataContext.tsx:1635

### device_catalog
- select: services/careApi.ts:239, services/data/dataLoaders.ts:84, services/dataContext.tsx:535
- select [edge]: supabase/functions/_shared/admin_agent/operations.ts:598
- insert: services/data/actions/registryActions.ts:112
- update: services/data/actions/registryActions.ts:147, services/data/actions/registryActions.ts:156
- delete: services/data/actions/registryActions.ts:169
- telas: /care

### finance_categories
- select: services/data/dataLoaders.ts:126, services/dataContext.tsx:542
- select [edge]: supabase/functions/_shared/admin_agent/operations.ts:575
- insert: services/data/actions/financialCategoryActions.ts:16
- update: services/data/actions/financialCategoryActions.ts:31
- delete: services/data/actions/financialCategoryActions.ts:37

### lead_state
- select: services/crm/conversationsApi.ts:50
- select [edge]: supabase/functions/crm-leads-api/index.ts:125
- delete [edge]: supabase/functions/crm-delete-conversation/index.ts:85
- telas: /, /conversations/:conversationId, /crm/conversations

### parts_inventory
- select: services/data/actions/partsActions.ts:101, services/data/dataLoaders.ts:123, services/dataContext.tsx:536
- insert: services/data/actions/partsActions.ts:121
- update: services/data/actions/partsActions.ts:156, services/data/actions/partsActions.ts:210
- delete: services/data/actions/partsActions.ts:171

### payable_debt_payments
- select: services/data/dataLoaders.ts:134, services/dataContext.tsx:1202, services/dataContext.tsx:550
- insert: services/data/actions/payablesActions.ts:184
- delete: services/data/actions/payablesActions.ts:227

### payable_debts
- select: services/data/actions/payablesActions.ts:206, services/data/actions/payablesActions.ts:232, services/data/dataLoaders.ts:131, services/dataContext.tsx:1167, services/dataContext.tsx:1252, services/dataContext.tsx:2020, services/dataContext.tsx:547
- select [edge]: supabase/functions/_shared/admin_agent/operations.ts:1014, supabase/functions/_shared/admin_agent/operations.ts:457, supabase/functions/_shared/admin_agent/operations.ts:992
- insert: services/data/actions/payablesActions.ts:104
- update: services/data/actions/payablesActions.ts:159
- delete: services/data/actions/payablesActions.ts:174

### pdv_quotes
- select: services/quotesApi.ts:80
- insert: services/quotesApi.ts:55
- update: services/quotesApi.ts:86
- telas: /pdv/orcamentos, /pdv/orcamentos/novo

### push_subscriptions
- select [edge]: supabase/functions/push-send/index.ts:720, supabase/functions/user-data-export/index.ts:65
- update [edge]: supabase/functions/push-send/index.ts:767, supabase/functions/push-send/index.ts:775, supabase/functions/push-send/index.ts:786, supabase/functions/push-subscribe/index.ts:82, supabase/functions/user-account-delete/index.ts:89
- upsert [edge]: supabase/functions/push-subscribe/index.ts:126

### reservation_message_settings
- select: services/data/dataLoaders.ts:75, services/dataContext.tsx:520
- upsert: services/data/actions/settingsActions.ts:85

### sale_items
- select [edge]: supabase/functions/warranty-public/index.ts:156, supabase/functions/warranty-public/index.ts:229

### sales
- select: services/data/dataLoaders.ts:44, services/dataContext.tsx:712
- select [edge]: supabase/functions/_shared/care/repository.ts:117, supabase/functions/send-receipt-whatsapp/index.ts:168, supabase/functions/warranty-link-create/index.ts:98, supabase/functions/warranty-public/index.ts:156, supabase/functions/warranty-public/index.ts:229
- update: services/warrantiesApi.ts:64, services/warrantiesApi.ts:79
- telas: /warranties

### sellers
- select: services/crm/adminAgentApi.ts:53, services/data/dataLoaders.ts:81, services/dataContext.tsx:526
- select [edge]: supabase/functions/_shared/admin_agent/operations.ts:556, supabase/functions/admin-manage-user/index.ts:148, supabase/functions/admin-manage-user/index.ts:159, supabase/functions/admin-manage-user/index.ts:441, supabase/functions/admin-provision-user/index.ts:331, supabase/functions/crm-auth-handoff/index.ts:76, supabase/functions/crm-send-message/index.ts:85, supabase/functions/send-receipt-whatsapp/index.ts:177
- insert: services/data/actions/registryActions.ts:23
- insert [edge]: supabase/functions/admin-manage-user/index.ts:194, supabase/functions/admin-provision-user/index.ts:307, supabase/functions/admin-provision-user/index.ts:410
- update: services/data/actions/registryActions.ts:45
- update [edge]: supabase/functions/admin-manage-user/index.ts:182, supabase/functions/admin-manage-user/index.ts:329, supabase/functions/admin-provision-user/index.ts:354
- delete: services/data/actions/registryActions.ts:54
- delete [edge]: supabase/functions/admin-manage-user/index.ts:455
- telas: /admin-agent, /crm/admin-agent

### simulator_trade_in_adjustments
- select: services/data/dataLoaders.ts:78, services/dataContext.tsx:523
- select [edge]: supabase/functions/crm-simulator-quote/index.ts:439
- update: services/data/actions/simulatorActions.ts:96
- upsert: services/data/actions/simulatorActions.ts:72
- delete: services/data/actions/simulatorActions.ts:102

### simulator_trade_in_values
- select: services/data/dataLoaders.ts:77, services/dataContext.tsx:522
- select [edge]: supabase/functions/crm-simulator-quote/index.ts:438
- update: services/data/actions/simulatorActions.ts:50
- upsert: services/data/actions/simulatorActions.ts:27
- delete: services/data/actions/simulatorActions.ts:56

### stock_items
- select: services/data/actions/partsActions.ts:225, services/data/actions/partsActions.ts:70, services/data/dataLoaders.ts:82, services/dataContext.tsx:1336, services/dataContext.tsx:2307, services/dataContext.tsx:533
- select [edge]: supabase/functions/_shared/admin_agent/operations.ts:1125, supabase/functions/_shared/admin_agent/operations.ts:1573, supabase/functions/_shared/admin_agent/operations.ts:1584, supabase/functions/_shared/admin_agent/operations.ts:278, supabase/functions/_shared/admin_agent/operations.ts:746, supabase/functions/crm-simulator-quote/index.ts:225, supabase/functions/warranty-public/index.ts:156, supabase/functions/warranty-public/index.ts:229
- insert: services/dataContext.tsx:1293
- update: services/dataContext.tsx:1381
- delete: services/dataContext.tsx:1509

### stock_reservations
- select: services/data/dataLoaders.ts:83, services/dataContext.tsx:1842, services/dataContext.tsx:1847, services/dataContext.tsx:1848, services/dataContext.tsx:2308, services/dataContext.tsx:534
- select [edge]: supabase/functions/_shared/admin_agent/operations.ts:1078, supabase/functions/_shared/admin_agent/operations.ts:316
- update: services/dataContext.tsx:1456

### stores
- select: services/data/dataLoaders.ts:79, services/dataContext.tsx:524
- insert: services/data/actions/registryActions.ts:63
- update: services/data/actions/registryActions.ts:77
- delete: services/data/actions/registryActions.ts:86

### tenant_members
- select [edge]: supabase/functions/admin-provision-user/index.ts:155
- insert [edge]: supabase/functions/admin-provision-user/index.ts:126
- update [edge]: supabase/functions/admin-manage-user/index.ts:221

### transactions
- select: services/data/dataLoaders.ts:24, services/dataContext.tsx:1230, services/dataContext.tsx:1250, services/dataContext.tsx:1411, services/dataContext.tsx:1577, services/dataContext.tsx:1650
- select [edge]: supabase/functions/_shared/admin_agent/operations.ts:1390, supabase/functions/_shared/admin_agent/operations.ts:483
- insert: services/dataContext.tsx:1775
- update: services/dataContext.tsx:1893, services/dataContext.tsx:1922

### user_access_roles
- select: contexts/AuthContext.tsx:41, services/crm/conversationsApi.ts:31, services/settingsApi.ts:42
- select [edge]: supabase/functions/admin-manage-user/index.ts:250, supabase/functions/crm-send-message/index.ts:71, supabase/functions/user-data-export/index.ts:84
- update [edge]: supabase/functions/admin-manage-user/index.ts:382
- upsert [edge]: supabase/functions/admin-provision-user/index.ts:101
- telas: /, /conversations/:conversationId, /crm/conversations, /settings

### user_consents
- select: hooks/useConsents.ts:30
- select [edge]: supabase/functions/user-data-export/index.ts:71
- update: hooks/useConsents.ts:110
- upsert: hooks/useConsents.ts:80
- telas: /crm/settings, /settings

### user_profiles
- select: contexts/AuthContext.tsx:65, services/crm/adminAgentApi.ts:52
- select [edge]: supabase/functions/_shared/admin_agent/identity.ts:38, supabase/functions/_shared/crm.ts:94, supabase/functions/admin-manage-user/index.ts:104, supabase/functions/admin-manage-user/index.ts:120, supabase/functions/admin-manage-user/index.ts:236, supabase/functions/admin-manage-user/index.ts:424, supabase/functions/admin-manage-user/index.ts:77, supabase/functions/admin-provision-user/index.ts:141, supabase/functions/admin-provision-user/index.ts:243, supabase/functions/crm-auth-handoff/index.ts:66, supabase/functions/user-data-export/index.ts:54, supabase/functions/warranty-link-create/index.ts:77
- insert [edge]: supabase/functions/admin-provision-user/index.ts:273, supabase/functions/admin-provision-user/index.ts:372, supabase/functions/admin-provision-user/index.ts:430
- update [edge]: supabase/functions/admin-manage-user/index.ts:339, supabase/functions/admin-manage-user/index.ts:360
- telas: /admin-agent, /crm/admin-agent

### warranty_public_tokens
- select [edge]: supabase/functions/warranty-public/index.ts:212
- update [edge]: supabase/functions/warranty-public/index.ts:246

## RPC (80)
- `add_lead_note`: — · [edge] supabase/functions/crm-leads-api/actions.ts:246
- `admin_agent_account_balances`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:195
- `admin_agent_create_creditor`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1858
- `admin_agent_create_customer`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1837
- `admin_agent_create_sale`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1887
- `admin_agent_create_stock_item`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1811
- `admin_agent_delete_stock_item`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1829
- `admin_agent_delete_transaction`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1879
- `admin_agent_financial_summary`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:350
- `admin_agent_inventory_summary`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:394
- `admin_agent_pay_payable_debt`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1768
- `admin_agent_receive_debt_payment`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1743
- `admin_agent_register_transaction`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1721
- `admin_agent_release_reservation`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1793
- `admin_agent_reserve_stock`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1705
- `admin_agent_sales_summary`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:378
- `admin_agent_transfer`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1679
- `admin_agent_update_customer`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1849
- `admin_agent_update_stock_item`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1820
- `admin_agent_update_transaction`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1870
- `admin_agent_upsert_device_catalog`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1905
- `admin_agent_upsert_finance_category`: — · [edge] supabase/functions/_shared/admin_agent/operations.ts:1897
- `bulk_update_leads`: — · [edge] supabase/functions/crm-leads-api/actions.ts:255
- `cancel_broadcast`: — · [edge] supabase/functions/crm-n8n-api/index.ts:250
- `cancel_sale`: services/dataContext.tsx:2287
- `cancel_transaction`: services/dataContext.tsx:1989
- `care_cancel_contract`: services/careApi.ts:118 · telas: /care
- `care_confirm_installment_payment`: services/careApi.ts:106 · telas: /care
- `care_consume_otp_attempt`: — · [edge] supabase/functions/care-sign-public/index.ts:325
- `care_contract_dossier`: services/careApi.ts:87 · telas: /care
- `care_contract_inspections_json`: services/careApi.ts:88 · telas: /care
- `care_create_contract`: services/careApi.ts:62 · telas: /pdv, /pdv/nova-venda
- `care_dashboard`: services/careApi.ts:184 · telas: /care
- `care_deliver_benefit`: services/careApi.ts:114 · telas: /care
- `care_open_service_request`: services/careApi.ts:155 · telas: /care
- `care_open_signature_session`: — · [edge] supabase/functions/care-contract/index.ts:163
- `care_quote_for_sale_item`: services/careApi.ts:56 · telas: /pdv, /pdv/nova-venda
- `care_reactivate_after_inspection`: services/careApi.ts:95 · telas: /care
- `care_refresh_suspensions`: services/careApi.ts:75 · telas: /care
- `care_register_document`: — · [edge] supabase/functions/care-contract/index.ts:70
- `care_sign_session`: — · [edge] supabase/functions/care-sign-public/index.ts:333
- `care_simulate`: services/careApi.ts:59 · telas: /care
- `care_update_service_request`: services/careApi.ts:171 · telas: /care
- `care_verify_event_chain`: services/careApi.ts:134 · telas: /care
- `claim_crm_uaz_avatar_jobs`: — · [edge] supabase/functions/_shared/uazAvatarJobs.ts:116
- `complete_crm_uaz_avatar_job`: — · [edge] supabase/functions/_shared/uazAvatarJobs.ts:75
- `create_sale_full`: services/dataContext.tsx:2069
- `crm_apply_channel_to_conversation`: services/crm/conversationsApi.ts:169 · [edge] supabase/functions/crm-conversation-handoff/index.ts:331, supabase/functions/crm-instagram-webhook-receiver/index.ts:312, supabase/functions/crm-send-message/index.ts:477, supabase/functions/crm-uaz-webhook-receiver/index.ts:689 · telas: /, /conversations/:conversationId, /crm/conversations
- `crm_fanout_event_log`: — · [edge] supabase/functions/crm-event-publisher/index.ts:43
- `crm_refresh_lead_purchase_metrics`: — · [edge] supabase/functions/crm-leads-api/actions.ts:236
- `crm_upsert_lead_by_identity_rpc`: — · [edge] supabase/functions/crm-instagram-webhook-receiver/index.ts:239, supabase/functions/crm-n8n-api/index.ts:129
- `customer_ids_by_normalized_cpf`: — · [edge] supabase/functions/warranty-public/index.ts:135
- `delete_debt_cascade`: services/dataContext.tsx:1749
- `enqueue_crm_uaz_avatar_job`: — · [edge] supabase/functions/_shared/uazAvatarJobs.ts:56
- `get_broadcast_stats`: — · [edge] supabase/functions/crm-n8n-api/index.ts:242
- `get_cashback_summary`: services/crm/cashbackApi.ts:15 · telas: /cashback, /crm/cashback
- `get_crm_ads_dashboard`: services/crm/adsApi.ts:77 · telas: /ads, /crm/ads
- `get_crm_statistics`: services/crm/statisticsApi.ts:16 · [edge] supabase/functions/crm-n8n-api/index.ts:226 · telas: /crm/statistics, /statistics
- `get_lead_custom_values`: — · [edge] supabase/functions/crm-lead-profile/index.ts:49, supabase/functions/crm-leads-api/index.ts:79
- `get_lead_full_data`: services/crm/leadsAdminApi.ts:52 · [edge] supabase/functions/crm-lead-profile/index.ts:48, supabase/functions/crm-leads-api/index.ts:77 · telas: /crm/leads, /leads, /leads/:leadId
- `get_lead_state`: — · [edge] supabase/functions/crm-leads-api/index.ts:82
- `mark_lead_as_customer`: services/crm/leadsAdminApi.ts:59 · telas: /crm/leads, /leads, /leads/:leadId
- `move_crm_lead_stage`: services/crm/leadsAdminApi.ts:65 · telas: /crm/leads, /leads, /leads/:leadId
- `prepare_broadcast_recipients`: — · [edge] supabase/functions/crm-n8n-api/index.ts:234
- `record_ai_turn_event`: — · [edge] supabase/functions/crm-leads-api/actions.ts:163
- `release_stock_reservation`: services/dataContext.tsx:1482
- `remove_stock_item_cost`: services/data/actions/partsActions.ts:89
- `reserve_stock_item`: services/dataContext.tsx:1433
- `resolve_crm_default_store_id`: services/data/actions/settingsActions.ts:37 · [edge] supabase/functions/_shared/care/whatsapp.ts:16, supabase/functions/send-receipt-whatsapp/index.ts:87, supabase/functions/send-reservation-whatsapp/index.ts:85
- `search_crm_messages`: services/crm/conversationsApi.ts:115 · telas: /, /conversations/:conversationId, /crm/conversations
- `search_leads`: services/crm/leadsAdminApi.ts:42 · [edge] supabase/functions/crm-leads-api/index.ts:113 · telas: /crm/leads, /leads, /leads/:leadId
- `set_lead_custom_field`: — · [edge] supabase/functions/lead-form-public/index.ts:134
- `sync_crm_campaign_tag_mappings`: — · [edge] supabase/functions/crm-n8n-api/index.ts:260
- `test_webhook_subscription`: — · [edge] supabase/functions/crm-n8n-api/index.ts:271
- `transfer_between_accounts`: services/dataContext.tsx:1806
- `transfer_lead_store`: — · [edge] supabase/functions/crm-conversation-handoff/index.ts:321
- `update_sale_full`: services/dataContext.tsx:2219
- `upsert_crm_lead`: services/crm/conversationsApi.ts:147 · [edge] supabase/functions/care-contract/index.ts:128, supabase/functions/crm-n8n-api/index.ts:159, supabase/functions/crm-uaz-webhook-receiver/index.ts:568, supabase/functions/send-receipt-whatsapp/index.ts:150, supabase/functions/send-reservation-whatsapp/index.ts:120 · telas: /, /conversations/:conversationId, /crm/conversations
- `upsert_lead_state`: — · [edge] supabase/functions/crm-leads-api/actions.ts:114
- `upsert_repasse_commerce_state`: — · [edge] supabase/functions/crm-leads-api/actions.ts:134

## Edge functions invocadas (17)
- `admin-manage-user`: services/adminManageUser.ts:82 · telas: /settings
- `admin-provision-user`: services/adminProvision.ts:72 · telas: /pdv/nova-venda, /sellers, /settings
- `crm-audio-transcribe`: hooks/useTranscriber.ts:41 · telas: /, /conversations/:conversationId, /crm/conversations
- `crm-auth-handoff`: services/crmHandoff.ts:20, services/crmHandoff.ts:47
- `crm-conversation-handoff`: services/crm/conversationsApi.ts:99 · telas: /, /conversations/:conversationId, /crm/conversations
- `crm-delete-conversation`: services/crm/conversationsApi.ts:96 · telas: /, /conversations/:conversationId, /crm/conversations
- `crm-send-message`: services/crm/conversationsApi.ts:89, services/crm/conversationsApi.ts:93, supabase/functions/care-contract/index.ts:83, supabase/functions/send-receipt-whatsapp/index.ts:45, supabase/functions/send-reservation-whatsapp/index.ts:37 · telas: /, /conversations/:conversationId, /crm/conversations
- `crm-uaz-media-download`: components/crm/AudioMessage.tsx:78, components/crm/MessageBubble.tsx:391, components/crm/MessageBubble.tsx:627 · telas: /, /conversations/:conversationId, /crm/conversations
- `crm-uaz-message-action`: services/crm/conversationsApi.ts:86 · telas: /, /conversations/:conversationId, /crm/conversations
- `push-subscribe`: services/pushClient.ts:208, services/pushClient.ts:229 · telas: /crm/settings, /settings
- `sales-notify`: services/dataContext.tsx:2150
- `send-receipt-whatsapp`: utils/sendReceiptWhatsApp.ts:30, utils/sendReceiptWhatsApp.ts:37 · telas: /pdv, /pdv/nova-venda
- `send-reservation-whatsapp`: utils/sendReservationWhatsApp.ts:41 · telas: /inventory
- `user-account-delete`: pages/crm/SettingsPage.tsx:322, pages/crm/SettingsPage.tsx:353 · telas: /crm/settings, /settings
- `user-data-export`: pages/crm/SettingsPage.tsx:275 · telas: /crm/settings, /settings
- `warranty-link-create`: services/warrantiesApi.ts:38 · telas: /warranties
- `warranty-public`: pages/PublicWarranty.tsx:58 · telas: /warranties/:cpf, /warranty/:token

## Storage (3)
- bucket `admin-agent-reports` (uso): supabase/functions/_shared/admin_agent/reports.ts:209
- bucket `payable-debt-receipts` (upload, remove, createSignedUrl): pages/PayableDebts.tsx:276, pages/PayableDebts.tsx:307, pages/PayableDebts.tsx:322, pages/PayableDebts.tsx:331
- bucket `receipts` (upload, createSignedUrl): supabase/functions/send-receipt-whatsapp/index.ts:133, supabase/functions/send-receipt-whatsapp/index.ts:142

## Realtime (28)
- tabela `business_profile`: services/dataContext.tsx:721
- tabela `card_fee_settings`: services/dataContext.tsx:721
- tabela `cost_history`: services/dataContext.tsx:721
- tabela `costs`: services/dataContext.tsx:721
- tabela `creditors`: services/dataContext.tsx:721
- tabela `crm_channels`: services/crm/channelsApi.ts:127
- tabela `crm_conversations`: hooks/useCRMUnreadCount.ts:21, services/crm/conversationsApi.ts:194
- tabela `crm_leads`: services/crm/conversationsApi.ts:194
- tabela `crm_messages`: hooks/useMessagesPagination.ts:204, services/crm/conversationsApi.ts:194
- tabela `customers`: services/dataContext.tsx:721
- tabela `debt_payments`: services/dataContext.tsx:721
- tabela `debts`: services/dataContext.tsx:721
- tabela `device_catalog`: services/dataContext.tsx:721
- tabela `finance_categories`: services/dataContext.tsx:721
- tabela `parts_inventory`: services/dataContext.tsx:721
- tabela `payable_debt_payments`: services/dataContext.tsx:721
- tabela `payable_debts`: services/dataContext.tsx:721
- tabela `payment_methods`: services/dataContext.tsx:721
- tabela `sale_items`: services/dataContext.tsx:721
- tabela `sale_trade_in_items`: services/dataContext.tsx:721
- tabela `sales`: components/Layout.tsx:129, services/dataContext.tsx:721
- tabela `sellers`: services/dataContext.tsx:721
- tabela `simulator_trade_in_adjustments`: services/dataContext.tsx:721
- tabela `simulator_trade_in_values`: services/dataContext.tsx:721
- tabela `stock_items`: services/dataContext.tsx:721
- tabela `stock_reservations`: services/dataContext.tsx:721
- tabela `stores`: services/dataContext.tsx:721
- tabela `transactions`: services/dataContext.tsx:721

## Alertas (2)
- Tabelas do mapa sem uso no código (front + edge): `admin_agent_pending_actions`, `care_audit_log`, `care_contract_benefits`, `care_contract_inspections`, `care_contract_installments`, `crm_attendance_scripts`, `crm_automation_rules`, `crm_channel_store_links`, `crm_dispatch_runtime`, `crm_follow_up_tracker`, `crm_instagram_media_snapshots`, `crm_lead_custom_field_values`, `crm_lead_stage_history`, `crm_message_templates`, `crm_meta_ads_attributions`, `crm_meta_ads_groups`, `crm_settings`, `crm_uaz_avatar_jobs`, `crm_ui_preferences`, `crm_utm_config`, `tenant_transfers`, `tenants`
- Edge functions sem chamada no front (webhook, cron ou outra função?): `care-contract`, `care-sign-public`, `crm-admin-agent`, `crm-ai-agent-test-endpoint`, `crm-ai-inbound`, `crm-broadcast-worker`, `crm-event-publisher`, `crm-instagram-webhook-receiver`, `crm-lead-profile`, `crm-leads-api`, `crm-n8n-api`, `crm-scheduled-messages-worker`, `crm-simulator-quote`, `crm-uaz-avatar-refresh`, `crm-uaz-instance-admin`, `crm-uaz-webhook-receiver`, `lead-form-public`, `push-send`
