// Regras puras de anexos e áudio do compositor de conversas.

export const toUazTalkId = (phone: string | null, provider: string | null | undefined): string | null => {
  if (provider !== "uazapi" || !phone) return null;
  const digits = phone.replace(/\D/g, "");
  return digits ? `${digits}@s.whatsapp.net` : null;
};

export const isPreviewableAttachment = (file: { type: string }): boolean =>
  file.type.startsWith("image/") || file.type.startsWith("video/") || file.type.startsWith("audio/");

const EXTENSION_BY_MIME_FRAGMENT: Array<[fragment: string, extension: string]> = [
  ["jpeg", "jpg"],
  ["png", "png"],
  ["webp", "webp"],
  ["mp4", "mp4"],
  ["pdf", "pdf"],
];

export const getFileExtension = (file: { name: string; type: string }): string => {
  const fromName = file.name.split(".").pop()?.toLowerCase();
  if (fromName && /^[a-z0-9]{1,12}$/.test(fromName)) return fromName;
  return EXTENSION_BY_MIME_FRAGMENT.find(([fragment]) => file.type.includes(fragment))?.[1] ?? "bin";
};

export const formatBytes = (bytes: number): string =>
  bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export type AudioFormat = { ext: string; contentType: string; mediaType: string };

const WEBM_OPUS: AudioFormat = { ext: "webm", contentType: "audio/webm;codecs=opus", mediaType: "audio/webm" };

const AUDIO_FORMATS: Array<[matches: (mime: string) => boolean, format: AudioFormat]> = [
  [(mime) => mime.includes("ogg"), { ext: "ogg", contentType: "audio/ogg;codecs=opus", mediaType: "audio/ogg" }],
  [(mime) => mime.includes("webm"), WEBM_OPUS],
  [(mime) => mime.includes("mp4"), { ext: "m4a", contentType: "audio/mp4", mediaType: "audio/mp4" }],
  [(mime) => mime.includes("mpeg") || mime.includes("mp3"), { ext: "mp3", contentType: "audio/mpeg", mediaType: "audio/mpeg" }],
  [(mime) => mime.includes("wav"), { ext: "wav", contentType: "audio/wav", mediaType: "audio/wav" }],
];

/** Formato do arquivo de áudio gravado, pelo mime do gravador (ou do blob); webm/opus quando não reconhece. */
export const resolveAudioFormat = (mimeType: string): AudioFormat => {
  const normalized = String(mimeType || "").toLowerCase();
  return AUDIO_FORMATS.find(([matches]) => matches(normalized))?.[1] ?? WEBM_OPUS;
};

/** Caminho único no bucket crm-media, dentro da pasta da conversa. */
export const buildMediaPath = (conversationId: string, extension: string): string =>
  `${conversationId}/${Date.now()}_${Math.random().toString(36).slice(2, 10)}.${extension}`;
