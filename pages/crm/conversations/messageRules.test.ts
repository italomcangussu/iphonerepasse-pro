import { describe, expect, it } from "vitest";
import { formatThreadDayLabel, groupMessagesByDay, mergeVisibleMessages, messageTimeMs } from "./messageRules";

const NOW = new Date(2026, 4, 5, 15, 0, 0);

const message = (id: string, at: string, extra: { sent_at?: string | null; conversation_id?: string } = {}) => ({
  id,
  created_at: at,
  sent_at: extra.sent_at ?? null,
  conversation_id: extra.conversation_id ?? "c1",
});

describe("messageTimeMs", () => {
  it("prefers sent_at, falls back to created_at and treats invalid dates as 0", () => {
    expect(messageTimeMs({ created_at: "2026-05-05T10:00:00.000Z", sent_at: "2026-05-05T09:00:00.000Z" })).toBe(Date.parse("2026-05-05T09:00:00.000Z"));
    expect(messageTimeMs({ created_at: "2026-05-05T10:00:00.000Z" })).toBe(Date.parse("2026-05-05T10:00:00.000Z"));
    expect(messageTimeMs({ created_at: "lixo" })).toBe(0);
  });
});

describe("formatThreadDayLabel", () => {
  it("labels today, yesterday and older days", () => {
    expect(formatThreadDayLabel(new Date(2026, 4, 5, 8).toISOString(), NOW)).toBe("Hoje");
    expect(formatThreadDayLabel(new Date(2026, 4, 4, 23).toISOString(), NOW)).toBe("Ontem");
    expect(formatThreadDayLabel(new Date(2026, 4, 1, 12).toISOString(), NOW)).toBe(
      new Date(2026, 4, 1, 12).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" }),
    );
    expect(formatThreadDayLabel("lixo", NOW)).toBe("Sem data");
  });
});

describe("mergeVisibleMessages", () => {
  it("appends pending messages of the selected conversation that were not persisted yet, ordered by send time", () => {
    const persisted = [message("p2", "2026-05-05T10:02:00.000Z"), message("p1", "2026-05-05T10:01:00.000Z")];
    const pendingMessages = [
      message("opt-1", "2026-05-05T10:03:00.000Z"),
      message("p1", "2026-05-05T10:01:00.000Z"),
      message("opt-other", "2026-05-05T10:00:00.000Z", { conversation_id: "c2" }),
    ];
    expect(mergeVisibleMessages(persisted, pendingMessages, "c1").map((m) => m.id)).toEqual(["p1", "p2", "opt-1"]);
    expect(mergeVisibleMessages(persisted, pendingMessages, null).map((m) => m.id)).toEqual(["p1", "p2"]);
  });

  it("does not mutate the persisted list", () => {
    const persisted = [message("b", "2026-05-05T10:02:00.000Z"), message("a", "2026-05-05T10:01:00.000Z")];
    mergeVisibleMessages(persisted, [], "c1");
    expect(persisted.map((m) => m.id)).toEqual(["b", "a"]);
  });
});

describe("groupMessagesByDay", () => {
  it("groups consecutive messages of the same day and skips hidden ones", () => {
    const label = (value: string) => value.slice(0, 10);
    const groups = groupMessagesByDay(
      [message("a", "2026-05-04T10:00:00.000Z"), message("r", "2026-05-04T10:01:00.000Z"), message("b", "2026-05-05T10:00:00.000Z"), message("c", "2026-05-05T11:00:00.000Z")],
      new Set(["r"]),
      label,
    );
    expect(groups.map((group) => [group.label, group.messages.map((m) => m.id)])).toEqual([
      ["2026-05-04", ["a"]],
      ["2026-05-05", ["b", "c"]],
    ]);
  });

  it("uses sent_at for the day when present", () => {
    const groups = groupMessagesByDay([message("a", "2026-05-04T10:00:00.000Z", { sent_at: "2026-05-05T10:00:00.000Z" })], new Set(), (value) => value.slice(0, 10));
    expect(groups[0].label).toBe("2026-05-05");
  });
});
