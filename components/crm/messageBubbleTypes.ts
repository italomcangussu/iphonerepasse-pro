/** Mensagem como a bolha do CRM a desenha (linha de `crm_messages` já normalizada). */
export interface MessageBubbleMessage {
  id: string;
  conversation_id?: string;
  direction: 'inbound' | 'outbound';
  sender_type: string;
  content: string | null;
  created_at: string;
  sent_at?: string | null;
  status: string;
  media_url?: string | null;
  media_type?: string | null;
  provider_message_id?: string | null;
  sender_user_id?: string | null;
  sender_display_name?: string | null;
  error_message?: string | null;
  reply_to_provider_message_id?: string | null;
  reply_preview_text?: string | null;
  reaction_target_provider_message_id?: string | null;
  reaction_emoji?: string | null;
  webhook_payload?: Record<string, unknown> | null;
}
