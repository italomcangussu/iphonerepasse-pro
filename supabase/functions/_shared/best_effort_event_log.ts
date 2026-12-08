/**
 * Best-effort insert into `crm_event_log` for telemetry/audit rows written
 * from inside a flow that must not fail because of the log (webhooks, AI
 * dispatch, push delivery).
 *
 * Why console is the trail here: the row that failed IS the event log, so the
 * failure cannot be recorded there. supabase-js returns database errors
 * instead of throwing, so both the returned `error` and a thrown client error
 * are reported — before this helper, the returned one vanished silently.
 */
export type EventLogClient = {
  from(table: string): {
    insert(row: Record<string, unknown>): PromiseLike<{ error: { message?: string } | null }>;
  };
};

export async function insertEventLogBestEffort(
  supabase: EventLogClient,
  row: Record<string, unknown>,
  source: string,
): Promise<boolean> {
  const label = `[${source}] failed to log ${String(row.event_type ?? "event")}:`;
  try {
    const { error } = await supabase.from("crm_event_log").insert(row);
    if (!error) return true;
    console.warn(label, error.message ?? error);
  } catch (error) {
    console.warn(label, error);
  }
  return false;
}
