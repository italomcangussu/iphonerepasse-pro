-- Corrige os dados que o crm-uaz-webhook-receiver gravou errado até aqui
-- (o receiver já foi corrigido no mesmo pacote):
--  * mensagem de texto puro guardava o messageType do provedor
--    ("Conversation", "ExtendedTextMessage"...) em media_type, e o CRM a
--    tratava como mídia; texto é media_type null, como no crm-send-message;
--  * conversa 1:1 guardava o nome e a foto do contato em group_name e
--    group_avatar_url; esses campos são só de grupo (o nome e a foto de 1:1
--    vêm do lead).
-- updated_at das conversas fica como está: é correção de dado, não atividade.

begin;

update public.crm_messages
set media_type = null
where media_url is null
  and lower(media_type) in ('conversation', 'extendedtextmessage', 'extended_text_message', 'textmessage', 'text');

alter table public.crm_conversations disable trigger trg_crm_conversations_set_updated_at;

update public.crm_conversations
set group_name = null,
    group_avatar_url = null
where coalesce(is_group, false) = false
  and (group_name is not null or group_avatar_url is not null);

alter table public.crm_conversations enable trigger trg_crm_conversations_set_updated_at;

commit;
