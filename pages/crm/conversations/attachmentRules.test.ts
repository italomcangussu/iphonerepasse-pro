import { describe, expect, it } from "vitest";
import { buildMediaPath, formatBytes, getFileExtension, isPreviewableAttachment, resolveAudioFormat, toUazTalkId } from "./attachmentRules";

describe("toUazTalkId", () => {
  it("builds the WhatsApp JID only for UAZAPI channels", () => {
    expect(toUazTalkId("+55 (85) 99999-0000", "uazapi")).toBe("5585999990000@s.whatsapp.net");
    expect(toUazTalkId("+5585999990000", "instagram_official")).toBeNull();
    expect(toUazTalkId(null, "uazapi")).toBeNull();
    expect(toUazTalkId("abc", "uazapi")).toBeNull();
  });
});

describe("attachments", () => {
  it("previews images, videos and audios only", () => {
    expect(isPreviewableAttachment({ type: "image/png" })).toBe(true);
    expect(isPreviewableAttachment({ type: "video/mp4" })).toBe(true);
    expect(isPreviewableAttachment({ type: "audio/ogg" })).toBe(true);
    expect(isPreviewableAttachment({ type: "application/pdf" })).toBe(false);
  });

  it("takes the extension from the name, else from the mime type, else bin", () => {
    expect(getFileExtension({ name: "Foto.JPEG", type: "image/jpeg" })).toBe("jpeg");
    expect(getFileExtension({ name: "sem-extensao", type: "image/jpeg" })).toBe("jpg");
    expect(getFileExtension({ name: "nome.com espaço", type: "image/png" })).toBe("png");
    expect(getFileExtension({ name: "x.", type: "image/webp" })).toBe("webp");
    expect(getFileExtension({ name: "clip-1", type: "video/mp4" })).toBe("mp4");
    expect(getFileExtension({ name: "doc-1", type: "application/pdf" })).toBe("pdf");
    expect(getFileExtension({ name: "arquivo-1", type: "" })).toBe("bin");
  });

  it("CURRENT BEHAVIOR: a name without a dot (up to 12 letters/digits) becomes the extension itself", () => {
    expect(getFileExtension({ name: "video", type: "video/mp4" })).toBe("video");
    expect(getFileExtension({ name: "arquivo", type: "" })).toBe("arquivo");
  });

  it("formats sizes in KB below 1 MB and in MB above", () => {
    expect(formatBytes(512)).toBe("0.5 KB");
    expect(formatBytes(1024 * 1024 - 1)).toBe("1024.0 KB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3.0 MB");
  });

  it("builds a media path inside the conversation folder", () => {
    expect(buildMediaPath("conv-1", "ogg")).toMatch(/^conv-1\/\d+_[a-z0-9]{1,8}\.ogg$/);
  });
});

describe("resolveAudioFormat", () => {
  it.each([
    ["audio/ogg;codecs=opus", { ext: "ogg", contentType: "audio/ogg;codecs=opus", mediaType: "audio/ogg" }],
    ["audio/webm", { ext: "webm", contentType: "audio/webm;codecs=opus", mediaType: "audio/webm" }],
    ["audio/mp4", { ext: "m4a", contentType: "audio/mp4", mediaType: "audio/mp4" }],
    ["audio/mpeg", { ext: "mp3", contentType: "audio/mpeg", mediaType: "audio/mpeg" }],
    ["AUDIO/MP3", { ext: "mp3", contentType: "audio/mpeg", mediaType: "audio/mpeg" }],
    ["audio/wav", { ext: "wav", contentType: "audio/wav", mediaType: "audio/wav" }],
    ["", { ext: "webm", contentType: "audio/webm;codecs=opus", mediaType: "audio/webm" }],
    ["audio/aac", { ext: "webm", contentType: "audio/webm;codecs=opus", mediaType: "audio/webm" }],
  ])("maps %s", (mime, expected) => {
    expect(resolveAudioFormat(mime)).toEqual(expected);
  });
});
