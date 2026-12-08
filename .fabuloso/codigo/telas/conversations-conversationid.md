# /conversations/:conversationId — pages/crm/ConversationsPage.tsx
Layout/guardas: ProtectedRoute · CRMStandaloneLayout · CRMRoleGate · Rota declarada em: pages/crm/CRMStandaloneApp.tsx

## Árvore de componentes
- ConversationsPage — pages/crm/ConversationsPage.tsx
  - AttachSheet — pages/crm/conversations/AttachSheet.tsx
  - AudioRecorder — components/crm/AudioRecorder.tsx
  - CRMAvatarContent — components/crm/CRMAvatarContent.tsx
  - CRMPageFrame — components/crm/CRMPageFrame.tsx
  - ConversationContextPanel — components/crm/ConversationContextPanel.tsx
    - AICommerceStatePanel — components/crm/AICommerceStatePanel.tsx
    - CRMAvatarContent — components/crm/CRMAvatarContent.tsx
  - ConversationMessagesPanel — components/crm/ConversationMessagesPanel.tsx
    - ConversationWorkspaceState — components/crm/ConversationWorkspaceState.tsx
    - MessageBubble — components/crm/MessageBubble.tsx
    - MessageThreadSkeleton — components/crm/ConversationWorkspaceState.tsx
  - ConversationsListPanel — components/crm/ConversationsListPanel.tsx
    - ConversationListItem — components/crm/ConversationListItem.tsx
      - CRMAvatarContent — components/crm/CRMAvatarContent.tsx
    - ConversationListSkeleton — components/crm/ConversationWorkspaceState.tsx
    - ConversationWorkspaceState — components/crm/ConversationWorkspaceState.tsx
  - EditMessageModal — pages/crm/conversations/MessageActionModals.tsx
    - Modal (ui)
  - ForwardMessageModal — pages/crm/conversations/MessageActionModals.tsx
    - Modal (ui)
  - LeadOptionsMenu — pages/crm/conversations/LeadOptionsMenu.tsx
    - LeadOptionsDropdown — pages/crm/conversations/LeadOptionsMenu.tsx
    - LeadOptionsSheet — pages/crm/conversations/LeadOptionsMenu.tsx
  - MediaViewer — pages/crm/conversations/MediaViewer.tsx
  - Modal (ui)
  - NewConversationModal — pages/crm/conversations/NewConversationModal.tsx
    - Modal (ui)
  - PermissionRequest — components/pwa/PermissionRequest.tsx
  - SaveViewModal — pages/crm/conversations/SaveViewModal.tsx
    - Modal (ui)
  - ThreadEmptyState — pages/crm/conversations/ThreadEmptyState.tsx

## Hooks
- useConversationDrafts — components/crm/useConversationDrafts.ts → —
- useIsMobile — components/ui/Modal.tsx → —
- useFeedback — components/ui/ToastProvider.tsx → —
- useToast — components/ui/ToastProvider.tsx → —
- useAuth — contexts/AuthContext.tsx → —
- usePageHeader — contexts/PageHeaderContext.tsx → —
- useDesktopContextMenu — hooks/useDesktopContextMenu.tsx → —
- useDialogA11y — hooks/useDialogA11y.ts → —
- useDisclosure — hooks/useDisclosure.ts → —
- useMessagesPagination — hooks/useMessagesPagination.ts → crm_messages(s) · realtime crm_messages
- usePermissionState — hooks/usePermissionState.ts → —
- useTranscriber — hooks/useTranscriber.ts → edge crm-audio-transcribe
- useConversationFilters — pages/crm/conversations/useConversationFilters.ts → ai_turn_events(s) crm_channels(s) crm_conversations(s,i,u) crm_filter_views(s,i,d) crm_leads(u) crm_messages(s,u) +2 · rpc crm_apply_channel_to_conversation, search_crm_messages, upsert_crm_lead · edge crm-conversation-handoff, crm-delete-conversation, crm-send-message, crm-uaz-message-action · realtime crm_conversations, crm_leads, crm_messages
- useFiltersCollapsed — pages/crm/conversations/useConversationFilters.ts → —
- useSaveViewDialog — pages/crm/conversations/useConversationFilters.ts → ai_turn_events(s) crm_channels(s) crm_conversations(s,i,u) crm_filter_views(s,i,d) crm_leads(u) crm_messages(s,u) +2 · rpc crm_apply_channel_to_conversation, search_crm_messages, upsert_crm_lead · edge crm-conversation-handoff, crm-delete-conversation, crm-send-message, crm-uaz-message-action · realtime crm_conversations, crm_leads, crm_messages
- useSavedFilterViews — pages/crm/conversations/useConversationFilters.ts → ai_turn_events(s) crm_channels(s) crm_conversations(s,i,u) crm_filter_views(s,i,d) crm_leads(u) crm_messages(s,u) +2 · rpc crm_apply_channel_to_conversation, search_crm_messages, upsert_crm_lead · edge crm-conversation-handoff, crm-delete-conversation, crm-send-message, crm-uaz-message-action · realtime crm_conversations, crm_leads, crm_messages
- useMessageSearch — pages/crm/conversations/useMessageSearch.ts → ai_turn_events(s) crm_channels(s) crm_conversations(s,i,u) crm_filter_views(s,i,d) crm_leads(u) crm_messages(s,u) +2 · rpc crm_apply_channel_to_conversation, search_crm_messages, upsert_crm_lead · edge crm-conversation-handoff, crm-delete-conversation, crm-send-message, crm-uaz-message-action · realtime crm_conversations, crm_leads, crm_messages
- useNewConversation — pages/crm/conversations/useNewConversation.ts → ai_turn_events(s) crm_channels(s) crm_conversations(s,i,u) crm_filter_views(s,i,d) crm_leads(u) crm_messages(s,u) +2 · rpc crm_apply_channel_to_conversation, search_crm_messages, upsert_crm_lead · edge crm-conversation-handoff, crm-delete-conversation, crm-send-message, crm-uaz-message-action · realtime crm_conversations, crm_leads, crm_messages

## Dados alcançados
| Recurso | Operações | Onde |
|---|---|---|
| edge crm-audio-transcribe | — | hooks/useTranscriber.ts:41 |
| edge crm-conversation-handoff | — | services/crm/conversationsApi.ts:99 |
| edge crm-delete-conversation | — | services/crm/conversationsApi.ts:96 |
| edge crm-send-message | — | services/crm/conversationsApi.ts:89, services/crm/conversationsApi.ts:93 |
| edge crm-uaz-media-download | — | components/crm/AudioMessage.tsx:78, components/crm/MessageBubble.tsx:391, components/crm/MessageBubble.tsx:627 |
| edge crm-uaz-message-action | — | services/crm/conversationsApi.ts:86 |
| realtime crm_conversations | — | services/crm/conversationsApi.ts:194 |
| realtime crm_leads | — | services/crm/conversationsApi.ts:194 |
| realtime crm_messages | — | hooks/useMessagesPagination.ts:204, services/crm/conversationsApi.ts:194 |
| rpc crm_apply_channel_to_conversation | — | services/crm/conversationsApi.ts:169 |
| rpc search_crm_messages | — | services/crm/conversationsApi.ts:115 |
| rpc upsert_crm_lead | — | services/crm/conversationsApi.ts:147 |
| tabela ai_turn_events | select | services/crm/conversationsApi.ts:55 |
| tabela crm_channels | select | services/crm/conversationsApi.ts:28 |
| tabela crm_conversations | select, update, insert | services/crm/conversationsApi.ts:120, services/crm/conversationsApi.ts:154, services/crm/conversationsApi.ts:166, services/crm/conversationsApi.ts:34, services/crm/conversationsApi.ts:76 |
| tabela crm_filter_views | select, insert, delete | services/crm/conversationsApi.ts:174, services/crm/conversationsApi.ts:179, services/crm/conversationsApi.ts:182 |
| tabela crm_leads | update | services/crm/conversationsApi.ts:124 |
| tabela crm_messages | select, update | hooks/useMessagesPagination.ts:111, hooks/useMessagesPagination.ts:146, hooks/useMessagesPagination.ts:77, services/crm/conversationsApi.ts:106, services/crm/conversationsApi.ts:41, services/crm/conversationsApi.ts:67 +1 |
| tabela lead_state | select | services/crm/conversationsApi.ts:50 |
| tabela user_access_roles | select | services/crm/conversationsApi.ts:31 |
