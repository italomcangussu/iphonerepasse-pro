import { assertEquals } from "jsr:@std/assert@1";
import { detectAdSource } from "./ad_source.ts";

const withAdReply = (externalAdReply: Record<string, unknown>) => ({
  message: {
    content: { contextInfo: { externalAdReply } },
  },
});

Deno.test("an ad reply from Facebook is a Meta ad with id and title", () => {
  assertEquals(
    detectAdSource(withAdReply({
      sourceType: "ad",
      sourceApp: "facebook",
      sourceID: "123",
      title: "iPhone 13",
    })),
    { source: "meta_ads", sourceId: "123", sourceCampaignTitle: "iPhone 13" },
  );
});

Deno.test("ctwa source apps are click-to-WhatsApp, anything else Instagram", () => {
  assertEquals(
    detectAdSource(withAdReply({ showAdAttribution: true, sourceApp: "ctwa" }))
      ?.source,
    "click_to_whatsapp",
  );
  assertEquals(
    detectAdSource(withAdReply({ show_ad_attribution: "true" }))?.source,
    "instagram_ads",
  );
});

Deno.test("a contextInfo without ad attribution is not an ad", () => {
  assertEquals(detectAdSource(withAdReply({ title: "link preview" })), null);
  assertEquals(detectAdSource({ message: { text: "oi" } }), null);
});
