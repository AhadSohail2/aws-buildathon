export type EvolutionConnectionState = "open" | "close" | "connecting";

export type CreateInstanceInput = {
  instanceName: string;
  qrcode?: boolean;
  webhookUrl: string;
  webhookSecret: string;
  events?: readonly string[];
};

export type CreateInstanceResult = {
  instanceName: string;
  instanceId?: string;
  status?: string;
  hash?: string;
  qrcode?: {
    pairingCode?: string | null;
    code?: string | null;
    base64?: string | null;
    count?: number;
  };
  raw: unknown;
};

export type ConnectionStateResult = {
  instanceName: string;
  state: EvolutionConnectionState | string;
  raw: unknown;
};

export type ConnectResult = {
  pairingCode?: string | null;
  code?: string | null;
  base64?: string | null;
  count?: number;
  raw: unknown;
};

export type SendTextInput = {
  number: string;
  text: string;
};

export type SendTextResult = {
  key?: {
    remoteJid?: string;
    fromMe?: boolean;
    id?: string;
  };
  message?: unknown;
  raw: unknown;
};

/** Evolution POST /message/sendMedia/{instance} — image, video, document, or audio. */
export type SendMediaInput = {
  number: string;
  mediatype: "image" | "document" | "video" | "audio";
  /** Public HTTPS URL or base64 (with or without a data: URL prefix). */
  media: string;
  mimetype?: string;
  fileName?: string;
  caption?: string;
};

export type SendMediaResult = SendTextResult;

export type FindMessagesInput = {
  remoteJid: string;
  page?: number;
  offset?: number;
};

export class EvolutionApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "EvolutionApiError";
    this.status = status;
    this.body = body;
  }
}
