import { useEffect, useRef, useState } from "react";
import * as conversationsApi from "../../../services/crm/conversationsApi";
import type { ConversationRow } from "../../../components/crm/conversationUi";
import { mergeMessageSearchResults, uniqueStoreIds, type MessageSearchResult } from "./conversationRules";

export type SearchMode = "leads" | "messages";

const SEARCH_DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 3;

/**
 * Busca de texto completo nas mensagens (US-010): com o modo "messages" e ao
 * menos 3 caracteres, consulta cada loja das conversas carregadas depois de
 * 300 ms parado e junta os resultados (um por mensagem, melhor rank primeiro).
 */
export const useMessageSearch = (conversations: ConversationRow[], search: string) => {
  const [searchMode, setSearchMode] = useState<SearchMode>("leads");
  const [messageSearchResults, setMessageSearchResults] = useState<MessageSearchResult[]>([]);
  const [searchingMessages, setSearchingMessages] = useState(false);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (searchMode !== "messages") { setMessageSearchResults([]); return; }
    if (search.trim().length < MIN_QUERY_LENGTH) { setMessageSearchResults([]); return; }
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(async () => {
      setSearchingMessages(true);
      try {
        const storeIds = uniqueStoreIds(conversations);
        if (storeIds.length === 0) {
          setMessageSearchResults([]);
          return;
        }
        const results = await Promise.all(storeIds.map((storeId) =>
          conversationsApi.searchStoreMessages(storeId, search.trim())
        ));
        const rows = results.flatMap(({ data }) => (data || []) as MessageSearchResult[]);
        setMessageSearchResults(mergeMessageSearchResults(rows));
      } catch { setMessageSearchResults([]); }
      finally { setSearchingMessages(false); }
    }, SEARCH_DEBOUNCE_MS);
    return () => { if (searchTimerRef.current) clearTimeout(searchTimerRef.current); };
  }, [conversations, search, searchMode]);

  return { searchMode, setSearchMode, messageSearchResults, setMessageSearchResults, searchingMessages };
};
