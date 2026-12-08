const UAZ_DEFAULT_SUBDOMAIN = "api";
const UAZ_SUBDOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export const UAZ_WEBHOOK_DEFAULT_EVENTS = [
  "messages",
  "messages_update",
  "messages_updates",
  "connection",
] as const;
export const UAZ_WEBHOOK_DEFAULT_EXCLUDES = ["wasSentByApi"] as const;

type AnyRecord = Record<string, unknown>;

const sanitizeText = (value: unknown): string | null => {
  if (value && typeof value === "object") return null;
  const normalized = String(value ?? "").trim();
  return normalized || null;
};

const normalizePhone = (value: unknown): string | null => {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const withCountry = digits.startsWith("55") ? digits : `55${digits}`;
  return `+${withCountry}`;
};

const asRecord = (value: unknown): AnyRecord => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as AnyRecord;
};

const hasRecordKeys = (value: AnyRecord): boolean =>
  Object.keys(value).length > 0;

const pickFirstText = (...values: unknown[]): string | null => {
  for (const value of values) {
    const normalized = sanitizeText(value);
    if (normalized) return normalized;
  }
  return null;
};

const normalizeComparableText = (value: unknown): string =>
  String(value ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const isUazUndecryptableText = (value: unknown): boolean => {
  const normalized = normalizeComparableText(value);
  if (!normalized) return false;
  return (
    normalized.includes("[undecryptable]") ||
    normalized.includes("nao foi possivel descriptografar") ||
    normalized.includes("nao foi possivel descriptografar a mensagem") ||
    normalized.includes("could not decrypt") ||
    normalized.includes("unable to decrypt")
  );
};

const toBoolean = (value: unknown): boolean => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  const normalized = String(value ?? "").trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "yes";
};

const getFileExtension = (value: unknown): string | null => {
  const text = sanitizeText(value);
  if (!text) return null;
  const clean = text.split("?")[0]?.split("#")[0] || "";
  const ext = clean.split(".").pop()?.trim().toLowerCase();
  if (!ext || ext === clean || !/^[a-z0-9]{1,12}$/.test(ext)) return null;
  return ext;
};

const normalizeMime = (value: unknown): string | null => {
  const text = sanitizeText(value)?.toLowerCase();
  if (!text) return null;
  if (text === "image/jpg") return "image/jpeg";
  return text;
};

const inferMediaKind = (
  mediaType: unknown,
  fileName?: unknown,
): "image" | "video" | "audio" | "document" => {
  const normalized = normalizeMime(mediaType) || "";
  const ext = getFileExtension(fileName) || "";

  if (
    normalized.includes("image") ||
    ["jpg", "jpeg", "png", "gif", "webp"].includes(ext)
  ) return "image";
  if (
    normalized.includes("video") || ["mp4", "mov", "m4v", "webm"].includes(ext)
  ) return "video";
  if (
    normalized.includes("audio") ||
    ["mp3", "m4a", "ogg", "opus", "wav", "aac"].includes(ext)
  ) return "audio";
  if (
    normalized.includes("document") ||
    normalized.includes("application/") ||
    normalized.includes("pdf") ||
    ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv"].includes(
      ext,
    )
  ) {
    return "document";
  }

  return "image";
};

export const isUazDownloadableMedia = (
  media: {
    mediaUrl?: string | null;
    mediaType?: string | null;
  },
  isUndecryptable = false,
): boolean => {
  if (isUndecryptable) return true;
  if (sanitizeText(media.mediaUrl)) return true;

  const mediaType = sanitizeText(media.mediaType);
  if (!mediaType) return false;

  const normalized = normalizeComparableText(mediaType);
  if (!normalized || normalized === "error") return false;

  return (
    [
      "image",
      "video",
      "audio",
      "document",
      "sticker",
      "ptt",
      "myaudio",
      "audiomessage",
      "audio_message",
      "ptv",
      "videoplay",
    ].includes(normalized) ||
    normalized.includes("image/") ||
    normalized.includes("video/") ||
    normalized.includes("audio/") ||
    normalized.includes("application/") ||
    normalized.includes("document") ||
    normalized.includes("sticker")
  );
};

const normalizeMessageIdList = (...values: unknown[]): string[] => {
  const ids: string[] = [];
  const add = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(add);
      return;
    }
    const id = sanitizeText(value);
    if (id && !ids.includes(id)) ids.push(id);
  };
  values.forEach(add);
  return ids;
};

export const isLocalOnlyProviderMessageId = (value: unknown): boolean => {
  const normalized = sanitizeText(value);
  return Boolean(
    normalized && /^(?:uaz|ig)(?:_[a-z]+)?_[0-9a-f]{32}$/i.test(normalized),
  );
};

const assertProviderConfirmedMessageId = (messageId: unknown): void => {
  if (isLocalOnlyProviderMessageId(messageId)) {
    throw new Error("Mensagem ainda não confirmada pelo provedor.");
  }
};

export const buildUazSendMessageRequest = (args: {
  number: string;
  content?: string | null;
  mediaUrl?: string | null;
  mediaType?: string | null;
  mediaFilename?: string | null;
  replyToProviderMessageId?: string | null;
  voiceNote?: boolean;
}): { endpoint: "/send/text" | "/send/media"; body: AnyRecord } => {
  const number = toUazNumber(args.number);
  if (!number) throw new Error("number obrigatório para envio UAZAPI.");

  const text = sanitizeText(args.content);
  const mediaUrl = sanitizeText(args.mediaUrl);
  const replyid = sanitizeText(args.replyToProviderMessageId);

  if (!mediaUrl) {
    if (!text) throw new Error("text obrigatório para envio UAZAPI.");
    return {
      endpoint: "/send/text",
      body: {
        number,
        text,
        ...(replyid ? { replyid } : {}),
      },
    };
  }

  const mediaKind = args.voiceNote
    ? "ptt"
    : inferMediaKind(args.mediaType, args.mediaFilename || args.mediaUrl);
  const mimetype = normalizeMime(args.mediaType);
  const docName = sanitizeText(args.mediaFilename);

  return {
    endpoint: "/send/media",
    body: {
      number,
      type: mediaKind,
      file: mediaUrl,
      ...(text ? { text } : {}),
      ...(mimetype ? { mimetype } : {}),
      ...(mediaKind === "document" && docName ? { docName } : {}),
      ...(replyid ? { replyid } : {}),
    },
  };
};

export const buildUazBaseUrl = (subdomain: unknown): string => {
  const raw = String(subdomain ?? "").trim().toLowerCase();
  const resolved = raw || UAZ_DEFAULT_SUBDOMAIN;

  if (!UAZ_SUBDOMAIN_REGEX.test(resolved)) {
    throw new Error("uaz_subdomain inválido.");
  }

  return `https://${resolved}.uazapi.com`;
};

export const resolveInstanceToken = (channel: AnyRecord): string | null =>
  pickFirstText(channel.uaz_instance_token, channel.api_key);

export const buildUazDownloadMessageRequest = (args: {
  messageId: string | null;
  mediaType?: string | null;
}): { endpoint: "/message/download"; body: AnyRecord } => {
  const messageId = pickFirstText(args.messageId);
  if (!messageId) {
    throw new Error("message_id obrigatório para download de mídia UAZAPI.");
  }

  return {
    endpoint: "/message/download",
    body: {
      id: messageId,
      return_link: true,
      return_base64: false,
      generate_mp3: inferMediaKind(args.mediaType, null) === "audio",
    },
  };
};

export const buildUazFindChatRequest = (args: {
  chatId: string | null;
}): { endpoint: "/chat/find"; body: AnyRecord } => {
  const chatId = pickFirstText(args.chatId);
  if (!chatId) {
    throw new Error("chat_id obrigatório para busca de chat UAZAPI.");
  }

  return {
    endpoint: "/chat/find",
    body: {
      wa_chatid: chatId,
    },
  };
};

export const buildUazChatDetailsRequest = (args: {
  talkId: string | null;
  preview: boolean;
}): { endpoint: "/chat/details"; body: AnyRecord } => {
  const talkId = pickFirstText(args.talkId);
  const number = String(talkId || "").split("@")[0].replace(/\D/g, "");
  if (!number) {
    throw new Error("talk_id obrigatório para detalhes do chat UAZAPI.");
  }

  return {
    endpoint: "/chat/details",
    body: {
      number,
      preview: args.preview,
    },
  };
};

export const parseUazChatAvatarUrl = (payload: unknown): string | null => {
  const root = asRecord(payload);
  const data = asRecord(root.data);
  const result = asRecord(root.result);
  const response = asRecord(root.response);
  const chats = Array.isArray(root.chats)
    ? root.chats
    : Array.isArray(data.chats)
    ? data.chats
    : Array.isArray(result.chats)
    ? result.chats
    : Array.isArray(response.chats)
    ? response.chats
    : [];
  const firstChat = asRecord(chats[0]);

  return pickFirstText(
    root.imagePreview,
    root.image_preview,
    root.image,
    root.avatarUrl,
    root.avatar_url,
    root.profilePictureUrl,
    root.profile_picture_url,
    root.picture,
    data.imagePreview,
    data.image_preview,
    data.image,
    data.avatarUrl,
    data.avatar_url,
    data.profilePictureUrl,
    data.profile_picture_url,
    data.picture,
    result.imagePreview,
    result.image_preview,
    result.image,
    result.avatarUrl,
    result.avatar_url,
    result.profilePictureUrl,
    result.profile_picture_url,
    result.picture,
    response.imagePreview,
    response.image_preview,
    response.image,
    response.avatarUrl,
    response.avatar_url,
    response.profilePictureUrl,
    response.profile_picture_url,
    response.picture,
    firstChat.imagePreview,
    firstChat.image_preview,
    firstChat.image,
    firstChat.avatarUrl,
    firstChat.avatar_url,
    firstChat.profilePictureUrl,
    firstChat.profile_picture_url,
    firstChat.picture,
  );
};

const collectCandidateUrls = (
  value: unknown,
  depth = 5,
  seen = new Set<AnyRecord>(),
): string[] => {
  if (depth < 0 || value === null || value === undefined) return [];
  if (typeof value === "string") {
    const text = value.trim();
    return /^https?:\/\//i.test(text) ? [text] : [];
  }
  if (typeof value !== "object" || Array.isArray(value)) return [];

  const rec = value as AnyRecord;
  if (seen.has(rec)) return [];
  seen.add(rec);

  const preferredKeys = [
    "mediaUrl",
    "media_url",
    "downloadUrl",
    "download_url",
    "fileUrl",
    "fileURL",
    "file_url",
    "publicUrl",
    "public_url",
    "signedUrl",
    "signed_url",
    "link",
    "url",
    "URL",
    "file",
  ];

  const urls: string[] = [];
  for (const key of preferredKeys) {
    urls.push(...collectCandidateUrls(rec[key], depth - 1, seen));
  }
  for (const [key, child] of Object.entries(rec)) {
    if (preferredKeys.includes(key)) continue;
    urls.push(...collectCandidateUrls(child, depth - 1, seen));
  }
  return urls;
};

export const parseUazDownloadedMedia = (
  payload: unknown,
): {
  mediaUrl: string | null;
  mediaType: string | null;
  mediaFilename: string | null;
} => {
  const root = asRecord(payload);
  const data = asRecord(root.data);
  const result = asRecord(root.result);
  const response = asRecord(root.response);

  const urls = collectCandidateUrls(payload);
  const mediaUrl = urls.find((url) =>
    !url.includes("mmg.whatsapp.net") &&
    !url.split("?")[0].toLowerCase().endsWith(".enc")
  ) ||
    urls[0] ||
    null;

  const rawMediaType = pickFirstText(
    root.mimetype,
    root.mimeType,
    root.mime_type,
    root.contentType,
    root.content_type,
    root.type,
    data.mimetype,
    data.mimeType,
    data.mime_type,
    data.contentType,
    data.content_type,
    data.type,
    result.mimetype,
    result.mimeType,
    result.mime_type,
    result.contentType,
    result.content_type,
    result.type,
    response.mimetype,
    response.mimeType,
    response.mime_type,
    response.contentType,
    response.content_type,
    response.type,
  );
  const mediaType =
    rawMediaType && normalizeComparableText(rawMediaType) !== "error"
      ? rawMediaType
      : null;

  const mediaFilename = pickFirstText(
    root.fileName,
    root.filename,
    root.name,
    root.docName,
    data.fileName,
    data.filename,
    data.name,
    data.docName,
    result.fileName,
    result.filename,
    result.name,
    result.docName,
    response.fileName,
    response.filename,
    response.name,
    response.docName,
  );

  return { mediaUrl, mediaType, mediaFilename };
};

export const parseUazDownloadedContent = (payload: unknown): string | null => {
  const root = asRecord(payload);
  const data = asRecord(root.data);
  const result = asRecord(root.result);
  const response = asRecord(root.response);
  const message = asRecord(root.message);
  const dataMessage = asRecord(data.message);
  const resultMessage = asRecord(result.message);
  const responseMessage = asRecord(response.message);

  const text = pickFirstText(
    root.text,
    root.body,
    root.caption,
    root.content,
    data.text,
    data.body,
    data.caption,
    data.content,
    result.text,
    result.body,
    result.caption,
    result.content,
    response.text,
    response.body,
    response.caption,
    response.content,
    message.text,
    message.body,
    message.caption,
    message.content,
    dataMessage.text,
    dataMessage.body,
    dataMessage.caption,
    dataMessage.content,
    resultMessage.text,
    resultMessage.body,
    resultMessage.caption,
    resultMessage.content,
    responseMessage.text,
    responseMessage.body,
    responseMessage.caption,
    responseMessage.content,
  );

  return isUazUndecryptableText(text) ? null : text;
};

export const isUazWebhookAuthMatch = (args: {
  expectedSecret?: unknown;
  receivedSecret?: unknown;
  instanceToken?: unknown;
  payloadToken?: unknown;
}): boolean => {
  const expectedSecret = sanitizeText(args.expectedSecret);
  const receivedSecret = sanitizeText(args.receivedSecret);
  const instanceToken = sanitizeText(args.instanceToken);
  const payloadToken = sanitizeText(args.payloadToken);

  if (!expectedSecret && !instanceToken) return true;
  if (expectedSecret && receivedSecret === expectedSecret) return true;
  if (instanceToken && payloadToken === instanceToken) return true;
  return false;
};

export const resolveAdminToken = (channel: AnyRecord): string | null =>
  pickFirstText(channel.uaz_admin_token);

export const resolveInstanceName = (channel: AnyRecord): string | null =>
  pickFirstText(channel.uaz_instance_name, channel.name);

export const extractUazInstanceName = (payload: AnyRecord): string | null => {
  const body = asRecord(payload.body);
  const data = asRecord(payload.data);
  return pickFirstText(
    payload.instanceName,
    payload.instance_name,
    payload.instance,
    body.instanceName,
    body.instance_name,
    body.instance,
    data.instanceName,
    data.instance_name,
    data.instance,
  );
};

export const extractUazChatId = (payload: AnyRecord): string | null => {
  const data = extractUazPayloadData(payload);
  const key = asRecord(payload.key);
  const dataKey = asRecord(data.key);
  const nestedMessage = asRecord(data.message);
  const nestedKey = asRecord(nestedMessage.key);
  const chat = asRecord(payload.chat || data.chat);

  return pickFirstText(
    payload.remoteJid,
    payload.chatid,
    payload.chatId,
    payload.talk_id,
    data.remoteJid,
    data.chatid,
    data.chatId,
    data.talk_id,
    nestedMessage.remoteJid,
    nestedMessage.chatid,
    nestedMessage.chatId,
    nestedMessage.talk_id,
    chat.wa_chatid,
    chat.chatid,
    chat.chatId,
    key.remoteJid,
    dataKey.remoteJid,
    nestedKey.remoteJid,
  );
};

const isGroupJid = (value: unknown): boolean =>
  String(value ?? "").trim().toLowerCase().endsWith("@g.us");

export const isUazGroupChat = (payload: AnyRecord): boolean => {
  const chatId = extractUazChatId(payload);
  if (isGroupJid(chatId)) return true;

  const data = extractUazPayloadData(payload);
  const key = asRecord(payload.key);
  const dataKey = asRecord(data.key);
  const nestedMessage = asRecord(data.message);
  const nestedKey = asRecord(nestedMessage.key);
  const chat = asRecord(payload.chat || data.chat);

  return Boolean(
    toBoolean(payload.isGroup) ||
      toBoolean(data.isGroup) ||
      toBoolean(nestedMessage.isGroup) ||
      isGroupJid(payload.remoteJid) ||
      isGroupJid(data.remoteJid) ||
      isGroupJid(nestedMessage.remoteJid) ||
      isGroupJid(chat.wa_chatid) ||
      isGroupJid(chat.chatid) ||
      isGroupJid(chat.chatId) ||
      isGroupJid(key.remoteJid) ||
      isGroupJid(dataKey.remoteJid) ||
      isGroupJid(nestedKey.remoteJid),
  );
};

export const extractUazParticipantName = (
  payload: AnyRecord,
): string | null => {
  const data = extractUazPayloadData(payload);
  const nestedMessage = asRecord(data.message);
  const sender = asRecord(
    payload.sender || data.sender || nestedMessage.sender,
  );
  const participant = asRecord(
    payload.participant || data.participant || nestedMessage.participant,
  );

  return pickFirstText(
    payload.participantName,
    payload.participant_name,
    payload.senderName,
    payload.pushName,
    data.participantName,
    data.participant_name,
    data.senderName,
    data.pushName,
    nestedMessage.participantName,
    nestedMessage.participant_name,
    nestedMessage.senderName,
    nestedMessage.pushName,
    sender.name,
    sender.pushName,
    participant.name,
    participant.pushName,
  );
};

export const extractUazGroupInfo = (
  payload: AnyRecord,
): {
  isGroup: boolean;
  groupJid: string | null;
  name: string | null;
  avatarUrl: string | null;
} => {
  const data = extractUazPayloadData(payload);
  const nestedMessage = asRecord(data.message);
  const chat = asRecord(payload.chat || data.chat);
  const group = asRecord(payload.group || data.group || nestedMessage.group);
  const key = asRecord(payload.key);
  const dataKey = asRecord(data.key);
  const nestedKey = asRecord(nestedMessage.key);
  const groupJid = pickFirstText(
    payload.groupJid,
    payload.group_jid,
    payload.remoteJid,
    data.groupJid,
    data.group_jid,
    data.remoteJid,
    nestedMessage.groupJid,
    nestedMessage.group_jid,
    nestedMessage.remoteJid,
    chat.wa_chatid,
    chat.chatid,
    chat.chatId,
    key.remoteJid,
    dataKey.remoteJid,
    nestedKey.remoteJid,
  );

  return {
    isGroup: isUazGroupChat(payload),
    groupJid: isGroupJid(groupJid) ? groupJid : null,
    name: pickFirstText(
      payload.groupName,
      payload.group_name,
      payload.subject,
      data.groupName,
      data.group_name,
      data.subject,
      nestedMessage.groupName,
      nestedMessage.group_name,
      nestedMessage.subject,
      group.name,
      group.subject,
      chat.name,
      chat.subject,
      chat.wa_name,
    ),
    avatarUrl: pickFirstText(
      payload.groupAvatarUrl,
      payload.group_avatar_url,
      payload.profilePictureUrl,
      payload.profile_picture_url,
      payload.picture,
      data.groupAvatarUrl,
      data.group_avatar_url,
      data.profilePictureUrl,
      data.profile_picture_url,
      data.picture,
      nestedMessage.groupAvatarUrl,
      nestedMessage.profilePictureUrl,
      group.avatarUrl,
      group.avatar_url,
      group.profilePictureUrl,
      group.profile_picture_url,
      group.picture,
      chat.avatarUrl,
      chat.avatar_url,
      chat.profilePictureUrl,
      chat.profile_picture_url,
      chat.picture,
    ),
  };
};

export const extractUazLeadAvatarUrl = (payload: AnyRecord): string | null => {
  const data = extractUazPayloadData(payload);
  const nestedMessage = asRecord(data.message);
  const contact = asRecord(
    payload.contact || data.contact || nestedMessage.contact,
  );
  const chat = asRecord(payload.chat || data.chat);
  const sender = asRecord(
    payload.sender || data.sender || nestedMessage.sender,
  );

  return pickFirstText(
    payload.avatarUrl,
    payload.avatar_url,
    payload.profilePictureUrl,
    payload.profile_picture_url,
    payload.picture,
    data.avatarUrl,
    data.avatar_url,
    data.profilePictureUrl,
    data.profile_picture_url,
    data.picture,
    nestedMessage.avatarUrl,
    nestedMessage.avatar_url,
    nestedMessage.profilePictureUrl,
    nestedMessage.profile_picture_url,
    nestedMessage.picture,
    contact.avatarUrl,
    contact.avatar_url,
    contact.profilePictureUrl,
    contact.profile_picture_url,
    contact.picture,
    chat.avatarUrl,
    chat.avatar_url,
    chat.profilePictureUrl,
    chat.profile_picture_url,
    chat.picture,
    sender.avatarUrl,
    sender.avatar_url,
    sender.profilePictureUrl,
    sender.profile_picture_url,
    sender.picture,
  );
};

const resolveFunctionsBaseUrl = (functionsBaseUrl?: string): string => {
  const explicit = sanitizeText(functionsBaseUrl);
  if (explicit) return explicit.replace(/\/$/, "");

  const deno = (globalThis as {
    Deno?: { env?: { get: (name: string) => string | undefined } };
  }).Deno;
  const supabaseUrl = deno?.env?.get("SUPABASE_URL") || "";
  if (!supabaseUrl) {
    throw new Error("SUPABASE_URL ausente para resolver URL do webhook.");
  }

  return supabaseUrl.replace(".supabase.co", ".functions.supabase.co").replace(
    /\/$/,
    "",
  );
};

export const resolveWebhookUrl = (
  channelId: string,
  webhookSecret: string | null = null,
  functionsBaseUrl?: string,
): string => {
  const normalizedChannelId = sanitizeText(channelId);
  if (!normalizedChannelId) throw new Error("channel_id é obrigatório.");

  const url = new URL(
    `${resolveFunctionsBaseUrl(functionsBaseUrl)}/crm-uaz-webhook-receiver`,
  );
  url.searchParams.set("channel_id", normalizedChannelId);

  const normalizedSecret = sanitizeText(webhookSecret);
  if (normalizedSecret) {
    url.searchParams.set("webhook_secret", normalizedSecret);
  }

  return url.toString();
};

export const buildUazWebhookRequest = (
  url: string,
  events: readonly string[] = UAZ_WEBHOOK_DEFAULT_EVENTS,
): AnyRecord => ({
  enabled: true,
  url,
  events: [...events],
  excludeMessages: [...UAZ_WEBHOOK_DEFAULT_EXCLUDES],
  addUrlEvents: false,
  addUrlTypesMessages: false,
});

export const toUazNumber = (value: unknown): string | null => {
  const raw = String(value ?? "").trim();
  if (!raw) return null;

  // Keep chat identifiers (group/newsletter/JID) untouched.
  if (raw.includes("@")) return raw;

  const digits = raw.replace(/\D/g, "");
  return digits || raw;
};

export const parseUazProviderMessageId = (payload: unknown): string | null => {
  const root = asRecord(payload);
  const rootMessage = asRecord(root.message);
  const direct = pickFirstText(
    root.message_id,
    root.messageId,
    root.mid,
    root.id,
    rootMessage.id,
    rootMessage.messageid,
    rootMessage.message_id,
    rootMessage.messageId,
  );
  if (direct) return direct;

  const keyId = pickFirstText(
    asRecord(root.key).id,
    asRecord(asRecord(root.message).key).id,
    asRecord(asRecord(root.data).key).id,
    asRecord(asRecord(root.response).key).id,
  );
  if (keyId) return keyId;

  const nested = pickFirstText(
    asRecord(root.data).id,
    asRecord(root.data).message_id,
    asRecord(root.data).messageId,
    asRecord(root.response).id,
    asRecord(root.response).message_id,
    asRecord(root.response).messageId,
  );

  return nested;
};

export const extractUazEvent = (payload: AnyRecord): string => {
  const body = asRecord(payload.body);
  const event = pickFirstText(
    payload.event,
    payload.EventType,
    payload.eventType,
    payload.type,
    body.event,
    body.EventType,
    body.eventType,
    body.type,
  );

  return String(event || "").trim().toLowerCase();
};

export const isUazMessageUpdateEvent = (event: unknown): boolean => {
  const normalized = String(event || "").trim().toLowerCase();
  return (
    normalized.includes("messages_update") ||
    normalized.includes("messages_updates") ||
    normalized.includes("messages.update") ||
    normalized.includes("messages.updates") ||
    normalized === "status" ||
    normalized === "message.update" ||
    normalized === "message.updates"
  );
};

export const extractUazPayloadData = (payload: AnyRecord): AnyRecord => {
  const data = asRecord(payload.data);
  if (hasRecordKeys(data)) return data;

  const body = asRecord(payload.body);
  if (hasRecordKeys(body)) {
    const messageRecord = asRecord(body.message);
    if (hasRecordKeys(messageRecord)) {
      return {
        ...body,
        ...messageRecord,
        message: messageRecord,
        type: pickFirstText(payload.type, body.type) || body.type,
      };
    }
    return body;
  }

  return payload;
};

export const isUazFromMe = (payload: AnyRecord): boolean => {
  const data = extractUazPayloadData(payload);
  const key = asRecord(data.key);
  const nestedMessage = asRecord(data.message);
  const nestedKey = asRecord(nestedMessage.key);

  return (
    toBoolean(payload.fromMe) ||
    toBoolean(payload.isFromMe) ||
    toBoolean(data.fromMe) ||
    toBoolean(data.isFromMe) ||
    toBoolean(nestedMessage.fromMe) ||
    toBoolean(nestedMessage.isFromMe) ||
    toBoolean(key.fromMe) ||
    toBoolean(nestedKey.fromMe)
  );
};

export const isUazApiEcho = (payload: AnyRecord): boolean => {
  const data = extractUazPayloadData(payload);
  const nestedMessage = asRecord(data.message);
  return (
    toBoolean(payload.wasSentByApi) ||
    toBoolean(data.wasSentByApi) ||
    toBoolean(nestedMessage.wasSentByApi)
  );
};

export const isEchoFromApi = (payload: AnyRecord): boolean => {
  const data = extractUazPayloadData(payload);
  const key = asRecord(payload.key);
  const dataKey = asRecord(data.key);
  const nestedMessage = asRecord(data.message);
  const nestedKey = asRecord(nestedMessage.key);

  return (
    toBoolean(payload.wasSentByApi) ||
    toBoolean(data.wasSentByApi) ||
    toBoolean(nestedMessage.wasSentByApi) ||
    toBoolean(payload.fromMe) ||
    toBoolean(data.fromMe) ||
    toBoolean(nestedMessage.fromMe) ||
    toBoolean(key.fromMe) ||
    toBoolean(dataKey.fromMe) ||
    toBoolean(nestedKey.fromMe) ||
    toBoolean(payload.isFromMe) ||
    toBoolean(data.isFromMe) ||
    toBoolean(nestedMessage.isFromMe)
  );
};

const normalizeInboundPhoneCandidate = (value: unknown): string | null => {
  const raw = String(value ?? "").trim();
  if (!raw) return null;

  const jidBase = raw.split("@")[0] || "";
  const normalized = normalizePhone(jidBase || raw);
  if (!normalized) return null;
  return normalized;
};

export const extractInboundPhone = (payload: AnyRecord): string | null => {
  const data = extractUazPayloadData(payload);
  const key = asRecord(payload.key);
  const dataKey = asRecord(data.key);
  const nestedMessage = asRecord(data.message);
  const nestedKey = asRecord(nestedMessage.key);
  const contact = asRecord(payload.contact);
  const chat = asRecord(payload.chat || data.chat);
  const groupFirstCandidate = pickFirstText(
    payload.participant,
    payload.sender_pn,
    payload.senderPn,
    data.participant,
    data.sender_pn,
    data.senderPn,
    nestedMessage.participant,
    nestedMessage.sender_pn,
    nestedMessage.senderPn,
    key.participant,
    dataKey.participant,
    nestedKey.participant,
    contact.phone,
    contact.number,
  );

  if (isUazGroupChat(payload)) {
    return normalizeInboundPhoneCandidate(groupFirstCandidate);
  }

  return (
    normalizeInboundPhoneCandidate(
      pickFirstText(
        payload.phone,
        payload.from,
        payload.remoteJid,
        payload.sender,
        payload.to,
        data.phone,
        data.from,
        data.remoteJid,
        data.sender,
        data.to,
        nestedMessage.sender_pn,
        nestedMessage.senderPn,
        nestedMessage.chatid,
        nestedMessage.chatId,
        nestedMessage.remoteJid,
        nestedMessage.from,
        nestedMessage.sender,
        nestedMessage.to,
        chat.phone,
        chat.wa_chatid,
        chat.wa_chatId,
        chat.chatid,
        chat.chatId,
        key.remoteJid,
        dataKey.remoteJid,
        dataKey.participant,
        nestedKey.remoteJid,
        nestedKey.participant,
        contact.phone,
        contact.number,
      ),
    )
  );
};

export const extractInboundText = (payload: AnyRecord): string | null => {
  const data = extractUazPayloadData(payload);
  const nestedMessage = asRecord(data.message);
  const extended = asRecord(nestedMessage.extendedTextMessage);
  const imageMessage = asRecord(nestedMessage.imageMessage);
  const videoMessage = asRecord(nestedMessage.videoMessage);
  const audioMessage = asRecord(nestedMessage.audioMessage);
  const documentMessage = asRecord(nestedMessage.documentMessage);
  const reactionMessage = asRecord(nestedMessage.reactionMessage);
  const content = asRecord(data.content);
  const nestedContent = asRecord(nestedMessage.content);

  const text = pickFirstText(
    payload.message,
    payload.text,
    payload.body,
    data.text,
    data.body,
    data.caption,
    data.messageText,
    nestedMessage.text,
    nestedMessage.body,
    nestedMessage.caption,
    nestedMessage.messageText,
    content.text,
    content.body,
    content.caption,
    nestedContent.text,
    nestedContent.body,
    nestedContent.caption,
    nestedContent.conversation,
    nestedMessage.content,
    nestedMessage.conversation,
    extended.text,
    imageMessage.caption,
    videoMessage.caption,
    audioMessage.caption,
    documentMessage.caption,
    reactionMessage.text,
  );

  return isUazUndecryptableText(text) ? null : text;
};

export const isUazUndecryptableMessage = (payload: AnyRecord): boolean => {
  const data = extractUazPayloadData(payload);
  const nestedMessage = asRecord(data.message);
  const content = asRecord(data.content);
  const nestedContent = asRecord(nestedMessage.content);
  const rawType = pickFirstText(
    payload.messageType,
    payload.message_type,
    payload.type,
    data.messageType,
    data.message_type,
    data.type,
    nestedMessage.messageType,
    nestedMessage.message_type,
    nestedMessage.type,
    content.messageType,
    content.type,
    nestedContent.messageType,
    nestedContent.type,
  );
  const rawText = pickFirstText(
    payload.message,
    payload.text,
    payload.body,
    payload.content,
    data.message,
    data.text,
    data.body,
    data.content,
    nestedMessage.text,
    nestedMessage.body,
    nestedMessage.content,
    content.text,
    content.body,
    nestedContent.text,
    nestedContent.body,
    nestedContent.conversation,
  );

  return normalizeComparableText(rawType) === "error" ||
    isUazUndecryptableText(rawText);
};

export const extractInboundMessageId = (payload: AnyRecord): string | null => {
  const data = extractUazPayloadData(payload);
  const key = asRecord(payload.key);
  const dataKey = asRecord(data.key);
  const nestedMessage = asRecord(data.message);
  const nestedKey = asRecord(nestedMessage.key);

  return pickFirstText(
    payload.message_id,
    payload.messageId,
    payload.mid,
    payload.id,
    data.message_id,
    data.messageId,
    data.mid,
    data.id,
    data.messageid,
    nestedMessage.id,
    nestedMessage.messageid,
    nestedMessage.message_id,
    nestedMessage.messageId,
    nestedMessage.mid,
    key.id,
    dataKey.id,
    nestedKey.id,
  );
};

// Provider message types that mean plain text, not media. Text is stored with
// media_type null, like the rest of the CRM (crm-send-message, MessageBubble).
const UAZ_TEXT_MESSAGE_TYPES = new Set([
  "conversation",
  "extendedtextmessage",
  "extended_text_message",
  "textmessage",
  "text",
]);

const isUazTextMessageType = (value: string | null): boolean =>
  Boolean(value) &&
  UAZ_TEXT_MESSAGE_TYPES.has(String(value).trim().toLowerCase());

export const extractUazMedia = (
  payload: AnyRecord,
): {
  mediaUrl: string | null;
  mediaType: string | null;
  mediaFilename: string | null;
} => {
  const data = extractUazPayloadData(payload);
  const nestedMessage = asRecord(data.message);
  const content = asRecord(data.content);
  const nestedContent = asRecord(nestedMessage.content);
  const imageMessage = asRecord(nestedMessage.imageMessage);
  const videoMessage = asRecord(nestedMessage.videoMessage);
  const audioMessage = asRecord(nestedMessage.audioMessage);
  const documentMessage = asRecord(nestedMessage.documentMessage);
  const stickerMessage = asRecord(nestedMessage.stickerMessage);

  const mediaUrl = pickFirstText(
    payload.mediaUrl,
    payload.media_url,
    payload.file,
    payload.url,
    payload.downloadUrl,
    data.mediaUrl,
    data.media_url,
    data.file,
    data.url,
    data.URL,
    data.downloadUrl,
    data.thumbnailUrl,
    content.mediaUrl,
    content.media_url,
    content.file,
    content.url,
    content.URL,
    nestedContent.mediaUrl,
    nestedContent.media_url,
    nestedContent.file,
    nestedContent.url,
    nestedContent.URL,
    imageMessage.url,
    imageMessage.URL,
    videoMessage.url,
    videoMessage.URL,
    audioMessage.url,
    audioMessage.URL,
    documentMessage.url,
    documentMessage.URL,
    stickerMessage.url,
    stickerMessage.URL,
  );

  const explicitType = pickFirstText(
    payload.mediaType,
    payload.media_type,
    payload.mimetype,
    data.mediaType,
    data.media_type,
    data.mimetype,
    data.messageType,
    content.mediaType,
    content.media_type,
    content.mimetype,
    nestedContent.mediaType,
    nestedContent.media_type,
    nestedContent.mimetype,
    nestedMessage.mediaType,
    nestedMessage.messageType,
    imageMessage.mimetype,
    videoMessage.mimetype,
    audioMessage.mimetype,
    documentMessage.mimetype,
    stickerMessage.mimetype,
  );

  const mediaFilename = pickFirstText(
    payload.mediaFilename,
    payload.fileName,
    payload.filename,
    payload.docName,
    data.mediaFilename,
    data.fileName,
    data.filename,
    data.docName,
    content.fileName,
    content.filename,
    nestedContent.fileName,
    nestedContent.filename,
    documentMessage.fileName,
  );

  let mediaType = normalizeComparableText(explicitType) === "error" ||
      isUazTextMessageType(explicitType)
    ? null
    : explicitType;
  if (
    mediaType &&
    ["ptt", "audiomessage", "audio_message"].includes(
      mediaType.trim().toLowerCase(),
    )
  ) {
    mediaType = "audio";
  }
  if (!mediaType) {
    if (hasRecordKeys(imageMessage)) mediaType = "image";
    else if (hasRecordKeys(videoMessage)) mediaType = "video";
    else if (hasRecordKeys(audioMessage)) mediaType = "audio";
    else if (hasRecordKeys(documentMessage)) mediaType = "document";
    else if (hasRecordKeys(stickerMessage)) mediaType = "image";
    else if (toBoolean(nestedContent.PTT) || toBoolean(nestedContent.ptt)) {
      mediaType = "audio";
    } else if (mediaUrl) {
      mediaType = inferMediaKind(mediaUrl, mediaFilename || mediaUrl);
    }
  }

  return {
    mediaUrl,
    mediaType,
    mediaFilename,
  };
};

export const extractUazReply = (
  payload: AnyRecord,
): { targetMessageId: string | null; previewText: string | null } => {
  const data = extractUazPayloadData(payload);
  const nestedMessage = asRecord(data.message);
  const extended = asRecord(nestedMessage.extendedTextMessage);
  const imageMessage = asRecord(nestedMessage.imageMessage);
  const videoMessage = asRecord(nestedMessage.videoMessage);
  const documentMessage = asRecord(nestedMessage.documentMessage);
  const nestedContent = asRecord(nestedMessage.content);

  const contextInfo = asRecord(data.contextInfo);
  const nestedContextInfo = asRecord(nestedMessage.contextInfo);
  const nestedContentContextInfo = asRecord(nestedContent.contextInfo);
  const extendedContextInfo = asRecord(extended.contextInfo);
  const imageContextInfo = asRecord(imageMessage.contextInfo);
  const videoContextInfo = asRecord(videoMessage.contextInfo);
  const documentContextInfo = asRecord(documentMessage.contextInfo);
  const quotedMessage = asRecord(
    contextInfo.quotedMessage ||
      nestedContextInfo.quotedMessage ||
      nestedContentContextInfo.quotedMessage ||
      extendedContextInfo.quotedMessage ||
      imageContextInfo.quotedMessage ||
      videoContextInfo.quotedMessage ||
      documentContextInfo.quotedMessage,
  );

  return {
    targetMessageId: pickFirstText(
      payload.replyid,
      payload.replyId,
      data.replyid,
      data.replyId,
      contextInfo.stanzaId,
      contextInfo.stanzaID,
      nestedContextInfo.stanzaId,
      nestedContextInfo.stanzaID,
      nestedContentContextInfo.stanzaId,
      nestedContentContextInfo.stanzaID,
      extendedContextInfo.stanzaId,
      extendedContextInfo.stanzaID,
      imageContextInfo.stanzaId,
      imageContextInfo.stanzaID,
      videoContextInfo.stanzaId,
      videoContextInfo.stanzaID,
      documentContextInfo.stanzaId,
      documentContextInfo.stanzaID,
    ),
    previewText: pickFirstText(
      payload.replyPreviewText,
      payload.reply_preview_text,
      data.replyPreviewText,
      data.reply_preview_text,
      quotedMessage.conversation,
      quotedMessage.text,
      extractInboundText(quotedMessage),
    ),
  };
};

export const extractUazReaction = (
  payload: AnyRecord,
): { targetMessageId: string | null; emoji: string | null } => {
  const data = extractUazPayloadData(payload);
  const nestedMessage = asRecord(data.message);
  const reactionMessage = asRecord(
    nestedMessage.reactionMessage || data.reactionMessage || data.reactMessage,
  );
  const reactionKey = asRecord(reactionMessage.key);

  return {
    targetMessageId: pickFirstText(
      data.reactionTargetProviderMessageId,
      data.reaction_target_provider_message_id,
      data.targetMessageId,
      data.target_message_id,
      reactionKey.id,
      reactionMessage.messageId,
      reactionMessage.message_id,
    ),
    emoji: pickFirstText(
      data.reactionEmoji,
      data.reaction_emoji,
      data.emoji,
      data.reaction,
      reactionMessage.text,
      reactionMessage.emoji,
    ),
  };
};

export const extractUazMessageStatus = (
  payload: AnyRecord,
): "pending" | "sent" | "delivered" | "read" | "failed" | null => {
  const data = extractUazPayloadData(payload);
  const raw = pickFirstText(
    payload.status,
    payload.ack,
    data.status,
    data.ack,
    data.messageStatus,
    data.message_status,
  )?.toLowerCase();

  if (!raw) return null;
  if (raw === "pending" || raw === "0") return "pending";
  if (raw === "sent" || raw === "server_ack" || raw === "1") return "sent";
  if (raw === "delivered" || raw === "delivery_ack" || raw === "2") {
    return "delivered";
  }
  if (
    raw === "read" || raw === "played" || raw === "read_ack" || raw === "3" ||
    raw === "4"
  ) return "read";
  if (raw === "failed" || raw === "error" || raw === "-1") return "failed";
  return null;
};

export const isUazDeletedMessageUpdate = (payload: AnyRecord): boolean => {
  const data = extractUazPayloadData(payload);
  const nestedMessage = asRecord(data.message);
  const protocol = asRecord(
    data.protocolMessage || nestedMessage.protocolMessage,
  );
  const type = pickFirstText(data.type, data.messageType, protocol.type)
    ?.toLowerCase();

  return Boolean(
    toBoolean(data.deleted) ||
      toBoolean(data.revoked) ||
      type === "revoke" ||
      type === "message_revoke" ||
      type === "protocol_message_revoke" ||
      String(type || "").includes("delete"),
  );
};

export const extractUazEditedText = (payload: AnyRecord): string | null => {
  const data = extractUazPayloadData(payload);
  const nestedMessage = asRecord(data.message);
  const protocol = asRecord(
    data.protocolMessage || nestedMessage.protocolMessage,
  );
  const editedMessage = asRecord(data.editedMessage || protocol.editedMessage);
  if (!hasRecordKeys(editedMessage)) return null;
  return extractInboundText({ data: { message: editedMessage } });
};

export const parseUazConnectionStatus = (
  payload: unknown,
): "unknown" | "connecting" | "connected" | "disconnected" | "error" => {
  const root = asRecord(payload);
  const status = asRecord(root.status);
  const instance = asRecord(root.instance);
  const statusValue = pickFirstText(
    status.status,
    status.state,
    instance.status,
    root.status,
    root.state,
  )?.toLowerCase();

  const connected = toBoolean(
    status.connected ?? root.connected ?? instance.connected,
  );
  const loggedIn = toBoolean(
    status.loggedIn ?? root.loggedIn ?? instance.loggedIn,
  );

  if (connected || loggedIn) return "connected";
  if (statusValue === "connecting" || statusValue === "open") {
    return "connecting";
  }
  if (statusValue === "error" || statusValue === "failed") return "error";
  if (
    statusValue === "disconnected" || statusValue === "close" ||
    statusValue === "closed"
  ) return "disconnected";

  return "unknown";
};

export type UazConnectionStatus =
  | "unknown"
  | "connecting"
  | "connected"
  | "disconnected"
  | "error";

export interface UazInstanceSnapshot {
  status: UazConnectionStatus;
  connected: boolean;
  loggedIn: boolean;
  /** Renderable QR image: a `data:`/`http(s):` URL ready for an <img src>, or null. */
  qrCode: string | null;
  /** Phone pairing code (alternative to scanning the QR), or null. */
  pairCode: string | null;
  /** Display name of the connected WhatsApp account, once paired. */
  profileName: string | null;
  /** Avatar URL of the connected WhatsApp account, once paired. */
  profilePicUrl: string | null;
  /** The connected line's phone number (digits only), once paired. */
  connectedNumber: string | null;
  instanceName: string | null;
}

const BASE64_IMAGE_REGEX = /^[A-Za-z0-9+/=\r\n]+$/;

/**
 * Normalize whatever UAZAPI returns in a `qrcode` field into something an
 * <img src> can render. UAZAPI has shipped this as a full `data:` URL, a bare
 * base64 PNG, or (rarely) an image URL — cover all three; anything else
 * (e.g. a raw WhatsApp ref string) is not directly renderable, so drop it.
 */
export const normalizeUazQrCode = (value: unknown): string | null => {
  const raw = sanitizeText(value);
  if (!raw) return null;
  if (/^data:image\//i.test(raw)) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  const compact = raw.replace(/\s+/g, "");
  if (compact.length >= 100 && BASE64_IMAGE_REGEX.test(raw)) {
    return `data:image/png;base64,${compact}`;
  }
  return null;
};

const collectSnapshotRecords = (payload: unknown): AnyRecord[] => {
  const root = asRecord(payload);
  const instance = asRecord(root.instance);
  const data = asRecord(root.data);
  const response = asRecord(root.response);
  const result = asRecord(root.result);
  const status = asRecord(root.status);
  // Instance details can nest one more level under data/response.
  const dataInstance = asRecord(data.instance);
  const responseInstance = asRecord(response.instance);
  return [
    root,
    instance,
    data,
    response,
    result,
    status,
    dataInstance,
    responseInstance,
  ].filter(hasRecordKeys);
};

const digitsFromJid = (value: unknown): string | null => {
  const raw = sanitizeText(value);
  if (!raw) return null;
  const digits = raw.split("@")[0]?.replace(/\D/g, "") || "";
  return digits || null;
};

/**
 * Parse a UAZAPI `/instance/connect` or `/instance/status` response into a
 * single, UI-friendly connection snapshot: normalized status, the QR image and
 * pairing code while pairing, and the connected account's identity once paired.
 * Field names vary across UAZAPI versions/nesting, so every record level is
 * probed.
 */
export const parseUazInstanceSnapshot = (
  payload: unknown,
): UazInstanceSnapshot => {
  const records = collectSnapshotRecords(payload);
  const pick = (...keys: string[]): string | null => {
    for (const record of records) {
      for (const key of keys) {
        const found = sanitizeText(record[key]);
        if (found) return found;
      }
    }
    return null;
  };
  const pickBool = (...keys: string[]): boolean => {
    for (const record of records) {
      for (const key of keys) {
        if (key in record && record[key] != null) return toBoolean(record[key]);
      }
    }
    return false;
  };

  const status = parseUazConnectionStatus(payload);
  const connected = status === "connected" ||
    pickBool("connected", "isConnected");
  const loggedIn = connected || pickBool("loggedIn", "isLoggedIn");

  const qrCode = normalizeUazQrCode(
    pick("qrcode", "qrCode", "qr_code", "qr", "base64", "qrCodeBase64"),
  );
  const pairCode = pick(
    "paircode",
    "pairCode",
    "pairingCode",
    "pairing_code",
    "code",
  );
  const connectedNumber = connected || loggedIn
    ? digitsFromJid(
      pick("owner", "wid", "jid", "phone", "phoneNumber", "number", "me"),
    )
    : null;

  return {
    status,
    connected,
    loggedIn,
    // Once connected, WhatsApp no longer needs a QR — never surface a stale one.
    qrCode: connected ? null : qrCode,
    pairCode: connected ? null : pairCode,
    profileName: pick("profileName", "profile_name", "pushName"),
    profilePicUrl: pick(
      "profilePicUrl",
      "profile_pic_url",
      "profilePictureUrl",
      "profile_picture_url",
      "picture",
    ),
    connectedNumber,
    instanceName: pick("instanceName", "instance_name", "name"),
  };
};

export const parseUazHttpError = (
  context: string,
  status: number,
  responseText: string,
): string => {
  const body = String(responseText || "").replace(/\s+/g, " ").trim().slice(
    0,
    240,
  );
  const reason = status === 401
    ? "unauthorized"
    : status === 403
    ? "forbidden"
    : status === 429
    ? "rate_limited"
    : status >= 500
    ? "provider_error"
    : "request_error";

  return `${context}:${status}:${reason}:${body || "no_response_body"}`;
};

export const buildUazMessageActionRequest = (args: {
  action: string;
  messageId: string | null;
  payload?: AnyRecord;
  fallbackNumber?: string | null;
}): { endpoint: string; body: AnyRecord } => {
  const normalizedAction = String(args.action || "").trim().toLowerCase();
  const payload = asRecord(args.payload);
  const messageId = pickFirstText(
    args.messageId,
    payload.id,
    payload.message_id,
    payload.messageId,
  );

  if (["mark_read", "markread", "read"].includes(normalizedAction)) {
    const ids = normalizeMessageIdList(
      payload.ids,
      payload.id,
      payload.message_ids,
      payload.messageIds,
      messageId,
    );
    if (ids.length === 0) {
      throw new Error("message_id obrigatório para ação mark_read.");
    }
    ids.forEach(assertProviderConfirmedMessageId);

    const number = toUazNumber(
      pickFirstText(payload.number, args.fallbackNumber),
    );
    if (!number) throw new Error("number obrigatório para ação mark_read.");

    return { endpoint: "/message/markread", body: { number, id: ids } };
  }

  if (normalizedAction === "presence") {
    const presence =
      pickFirstText(payload.presence, payload.state, payload.status) ||
      "composing";
    const number = toUazNumber(
      pickFirstText(payload.number, args.fallbackNumber),
    );
    if (!number) throw new Error("number obrigatório para ação presence.");

    return { endpoint: "/message/presence", body: { number, presence } };
  }

  if (normalizedAction === "delete") {
    if (!messageId) throw new Error("message_id obrigatório para ação delete.");
    assertProviderConfirmedMessageId(messageId);
    return { endpoint: "/message/delete", body: { id: messageId } };
  }

  if (normalizedAction === "edit") {
    if (!messageId) throw new Error("message_id obrigatório para ação edit.");
    assertProviderConfirmedMessageId(messageId);
    const text = pickFirstText(payload.text, payload.message, payload.content);
    if (!text) throw new Error("text obrigatório para ação edit.");
    return { endpoint: "/message/edit", body: { id: messageId, text } };
  }

  if (normalizedAction === "pin") {
    if (!messageId) throw new Error("message_id obrigatório para ação pin.");
    assertProviderConfirmedMessageId(messageId);
    const pin = payload.pin;
    const duration = payload.duration;
    return {
      endpoint: "/message/pin",
      body: {
        id: messageId,
        ...(typeof pin === "boolean" ? { pin } : {}),
        ...(typeof duration === "number" && Number.isFinite(duration)
          ? { duration }
          : {}),
      },
    };
  }

  if (normalizedAction === "react") {
    if (!messageId) throw new Error("message_id obrigatório para ação react.");
    assertProviderConfirmedMessageId(messageId);
    const text = pickFirstText(payload.text, payload.reaction, payload.emoji);
    if (!text) throw new Error("text obrigatório para ação react.");

    const number = toUazNumber(
      pickFirstText(payload.number, args.fallbackNumber),
    );
    if (!number) throw new Error("number obrigatório para ação react.");

    return {
      endpoint: "/message/react",
      body: { id: messageId, text, number },
    };
  }

  throw new Error(`Ação UAZAPI não suportada: ${normalizedAction}`);
};
