import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// O contrato de handoff IA ↔ humano da tela (pendente no topo, Assumir,
// Transferir para IA, trava do compositor, crm-conversation-handoff e
// em_atendimento_humano) é verificado por comportamento em
// ConversationsPage.characterization.test.tsx e ConversationsPage.leadOptions.test.tsx.
// Aqui fica só a regra de CSS do painel de mensagens, que o jsdom não calcula.

const messagesPanelSource = readFileSync('components/crm/ConversationMessagesPanel.tsx', 'utf8');

describe('ConversationMessagesPanel scroll contract', () => {
  it('does not create a nested vertical scroller inside the message groups', () => {
    // `overflow-x-hidden` computes the other axis to `auto` in browsers, which
    // makes the message group own an invisible vertical scroll and leaves the
    // latest bubble hidden behind the composer.
    expect(messagesPanelSource).toContain('space-y-4 overflow-x-clip');
    expect(messagesPanelSource).toContain('gap-1 overflow-x-clip');
    expect(messagesPanelSource).not.toContain('space-y-4 overflow-x-hidden');
    expect(messagesPanelSource).not.toContain('gap-1 overflow-x-hidden');
  });
});
