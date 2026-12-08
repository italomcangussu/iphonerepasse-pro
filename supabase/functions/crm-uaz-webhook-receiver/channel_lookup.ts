// Finds the crm_channels row a UAZAPI webhook belongs to.
//
// The webhook may identify its channel in several ways; they are tried in a
// fixed order and the first hit wins: explicit channel_id → instance name →
// instance token → api_key → store_id. Only the channel_id lookup accepts an
// inactive or non-uazapi row (the handler rejects those right after).

import { createServiceClient, jsonResponse } from "../_shared/crm.ts";

type SupabaseClient = ReturnType<typeof createServiceClient>;
export type ChannelRow = Record<string, unknown>;

export const CHANNEL_COLUMNS =
  "id, store_id, provider, is_active, webhook_secret, api_endpoint, uaz_subdomain, uaz_instance_name, uaz_instance_token, api_key, is_admin_console";

export interface ChannelLookupKeys {
  channelId: string | null;
  instanceName: string | null;
  payloadToken: string | null;
  storeId: string | null;
}

type Filter = [column: string, value: unknown];

interface LookupStrategy {
  key: keyof ChannelLookupKeys;
  filters: (value: string) => Filter[];
  // The direct id lookup reads a single row; the others take the first match.
  firstMatchOnly: boolean;
}

const activeUazapi = (column: string) => (value: string): Filter[] => [
  ["provider", "uazapi"],
  [column, value],
  ["is_active", true],
];

const LOOKUP_STRATEGIES: LookupStrategy[] = [
  { key: "channelId", filters: (id) => [["id", id]], firstMatchOnly: false },
  {
    key: "instanceName",
    filters: activeUazapi("uaz_instance_name"),
    firstMatchOnly: true,
  },
  {
    key: "payloadToken",
    filters: activeUazapi("uaz_instance_token"),
    firstMatchOnly: true,
  },
  {
    key: "payloadToken",
    filters: activeUazapi("api_key"),
    firstMatchOnly: true,
  },
  {
    key: "storeId",
    filters: (storeId) => [
      ["store_id", storeId],
      ["provider", "uazapi"],
      ["is_active", true],
    ],
    firstMatchOnly: true,
  },
];

const findChannel = async (
  supabase: SupabaseClient,
  strategy: LookupStrategy,
  value: string,
): Promise<ChannelRow | null | Response> => {
  let query = supabase.from("crm_channels").select(CHANNEL_COLUMNS);
  for (const [column, filterValue] of strategy.filters(value)) {
    query = query.eq(column, filterValue);
  }
  if (strategy.firstMatchOnly) query = query.limit(1);
  const { data, error } = await query.maybeSingle();
  if (error) return jsonResponse({ error: error.message }, 500);
  return (data as ChannelRow | null) || null;
};

// Returns the channel, null when no strategy matched, or the 500 Response of a
// failed query.
export const resolveChannel = async (
  supabase: SupabaseClient,
  keys: ChannelLookupKeys,
): Promise<ChannelRow | null | Response> => {
  for (const strategy of LOOKUP_STRATEGIES) {
    const value = keys[strategy.key];
    if (!value) continue;
    const found = await findChannel(supabase, strategy, value);
    if (found) return found;
  }
  return null;
};
