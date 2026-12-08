import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// The handler behavior (auth, routing, human attendance) is covered end-to-end
// in handler.test.ts (Deno). Only the gateway config lives here.
describe("send-receipt-whatsapp function configuration", () => {
  it("disables gateway JWT verification so browser CORS preflight reaches the function", () => {
    const config = readFileSync("supabase/config.toml", "utf8");

    expect(config).toContain("[functions.send-receipt-whatsapp]");
    expect(config).toMatch(/\[functions\.send-receipt-whatsapp\]\s+verify_jwt\s*=\s*false/);
  });
});
