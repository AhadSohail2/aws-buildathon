import {
  EVOLUTION_WEBHOOK_EVENTS,
  WEBHOOK_SECRET_HEADER,
  getEvolutionConfig,
  type EvolutionConfig,
} from "@/lib/evolution/config";
import {
  EvolutionApiError,
  type ConnectResult,
  type ConnectionStateResult,
  type CreateInstanceInput,
  type CreateInstanceResult,
  type FindMessagesInput,
  type SendTextInput,
  type SendTextResult,
} from "@/lib/evolution/types";

export class EvolutionClient {
  private readonly config: EvolutionConfig;

  constructor(config?: EvolutionConfig) {
    this.config = config ?? getEvolutionConfig();
  }

  async createInstance(input: CreateInstanceInput): Promise<CreateInstanceResult> {
    const body = {
      instanceName: input.instanceName,
      integration: "WHATSAPP-BAILEYS",
      qrcode: input.qrcode ?? true,
      webhook: {
        enabled: true,
        url: input.webhookUrl,
        byEvents: false,
        base64: true,
        headers: {
          [WEBHOOK_SECRET_HEADER]: input.webhookSecret,
        },
        events: [...(input.events ?? EVOLUTION_WEBHOOK_EVENTS)],
      },
    };

    const raw = await this.request<Record<string, unknown>>("POST", "/instance/create", body);
    const instance = asRecord(raw.instance) ?? raw;
    const qrcode = asRecord(raw.qrcode) ?? asRecord(instance.qrcode);

    return {
      instanceName: String(instance.instanceName ?? input.instanceName),
      instanceId:
        typeof instance.instanceId === "string"
          ? instance.instanceId
          : typeof instance.id === "string"
            ? instance.id
            : undefined,
      status: typeof instance.status === "string" ? instance.status : undefined,
      hash:
        typeof raw.hash === "string"
          ? raw.hash
          : typeof asRecord(raw.hash)?.apikey === "string"
            ? String(asRecord(raw.hash)?.apikey)
            : undefined,
      qrcode: qrcode
        ? {
            pairingCode: optionalString(qrcode.pairingCode),
            code: optionalString(qrcode.code),
            base64: optionalString(qrcode.base64),
            count: typeof qrcode.count === "number" ? qrcode.count : undefined,
          }
        : undefined,
      raw,
    };
  }

  async connectionState(instanceName: string): Promise<ConnectionStateResult> {
    const raw = await this.request<Record<string, unknown>>(
      "GET",
      `/instance/connectionState/${encodeURIComponent(instanceName)}`,
    );
    const instance = asRecord(raw.instance) ?? raw;
    return {
      instanceName: String(instance.instanceName ?? instanceName),
      state: String(instance.state ?? "close"),
      raw,
    };
  }

  async connect(instanceName: string): Promise<ConnectResult> {
    const raw = await this.request<Record<string, unknown>>(
      "GET",
      `/instance/connect/${encodeURIComponent(instanceName)}`,
    );
    return {
      pairingCode: optionalString(raw.pairingCode),
      code: optionalString(raw.code),
      base64: optionalString(raw.base64),
      count: typeof raw.count === "number" ? raw.count : undefined,
      raw,
    };
  }

  async setWebhook(
    instanceName: string,
    input: {
      url: string;
      webhookSecret: string;
      events?: readonly string[];
    },
  ): Promise<unknown> {
    return this.request("POST", `/webhook/set/${encodeURIComponent(instanceName)}`, {
      enabled: true,
      url: input.url,
      byEvents: false,
      base64: true,
      headers: {
        [WEBHOOK_SECRET_HEADER]: input.webhookSecret,
      },
      events: [...(input.events ?? EVOLUTION_WEBHOOK_EVENTS)],
    });
  }

  async sendText(instanceName: string, input: SendTextInput): Promise<SendTextResult> {
    const raw = await this.request<Record<string, unknown>>(
      "POST",
      `/message/sendText/${encodeURIComponent(instanceName)}`,
      {
        number: input.number,
        text: input.text,
      },
    );
    const key = asRecord(raw.key);
    return {
      key: key
        ? {
            remoteJid: optionalString(key.remoteJid) ?? undefined,
            fromMe: typeof key.fromMe === "boolean" ? key.fromMe : undefined,
            id: optionalString(key.id) ?? undefined,
          }
        : undefined,
      message: raw.message,
      raw,
    };
  }

  async findMessages(instanceName: string, input: FindMessagesInput): Promise<unknown> {
    return this.request("POST", `/chat/findMessages/${encodeURIComponent(instanceName)}`, {
      where: {
        key: {
          remoteJid: input.remoteJid,
        },
      },
      page: input.page ?? 1,
      offset: input.offset ?? 50,
    });
  }

  private async request<T>(
    method: "GET" | "POST" | "DELETE" | "PUT",
    path: string,
    body?: unknown,
  ): Promise<T> {
    const url = `${this.config.apiUrl}${path.startsWith("/") ? path : `/${path}`}`;
    const response = await fetch(url, {
      method,
      headers: {
        apikey: this.config.apiKey,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });

    const text = await response.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text) as unknown;
      } catch {
        parsed = text;
      }
    }

    if (!response.ok) {
      const message =
        typeof asRecord(parsed)?.message === "string"
          ? String(asRecord(parsed)?.message)
          : `Evolution API ${method} ${path} failed (${response.status})`;
      throw new EvolutionApiError(message, response.status, parsed);
    }

    return parsed as T;
  }
}

export function createEvolutionClient() {
  return new EvolutionClient();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function optionalString(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value === "string") return value;
  return undefined;
}
