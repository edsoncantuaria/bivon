import { createHmac, timingSafeEqual } from "node:crypto";
import type { Inbound, Option, OutMessage } from "../engine/types.js";

/** Tudo vem do ambiente: o painel nunca recebe nem exibe valores. */
export interface WhatsAppEnv { token: boolean; appSecret: boolean; verifyToken: boolean }
export function whatsappEnv(env: NodeJS.ProcessEnv = process.env): WhatsAppEnv {
  return {
    token: Boolean(env["WHATSAPP_TOKEN"]),
    appSecret: Boolean(env["WHATSAPP_APP_SECRET"]),
    verifyToken: Boolean(env["WHATSAPP_VERIFY_TOKEN"]),
  };
}
const graphBase = (): string => {
  const base = (process.env["WHATSAPP_API_BASE"] ?? "https://graph.facebook.com").replace(/\/$/, "");
  return `${base}/${process.env["WHATSAPP_API_VERSION"] ?? "v21.0"}`;
};

// --- entrada: verificação, assinatura e leitura do payload da Cloud API ---
export function verifyChallenge(query: Record<string, string | undefined>): string | null {
  const expected = process.env["WHATSAPP_VERIFY_TOKEN"] ?? "";
  if (!expected || query["hub.mode"] !== "subscribe" || query["hub.verify_token"] !== expected) return null;
  return query["hub.challenge"] ?? "";
}
export function verifySignature(raw: string, header: string | undefined, secret: string): boolean {
  if (!header || !secret || !header.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const given = Buffer.from(header.slice(7));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export interface WhatsAppEvent {
  phoneNumberId: string; messageId: string; from: string; name: string; input: Inbound | null;
}
interface RawMessage {
  id?: string; from?: string; type?: string; text?: { body?: string };
  interactive?: { button_reply?: { id?: string }; list_reply?: { id?: string } };
  button?: { text?: string };
}
interface RawValue {
  metadata?: { phone_number_id?: string };
  contacts?: { wa_id?: string; profile?: { name?: string } }[];
  messages?: RawMessage[];
}
function inboundOf(m: RawMessage): Inbound | null {
  if (m.type === "text" && m.text?.body) return { kind: "text", value: m.text.body.trim() };
  if (m.type === "interactive") {
    const id = m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id;
    return id ? { kind: "action", value: id } : null;
  }
  if (m.type === "button" && m.button?.text) return { kind: "text", value: m.button.text.trim() };
  return null;
}
/** Achata entry[].changes[].value.messages[] ignorando status de entrega e tipos sem tratamento. */
export function parseWebhook(payload: unknown): WhatsAppEvent[] {
  const events: WhatsAppEvent[] = [];
  const entries = (payload as { entry?: { changes?: { value?: RawValue }[] }[] } | null)?.entry ?? [];
  for (const entry of entries) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      const phoneNumberId = value?.metadata?.phone_number_id ?? "";
      for (const m of value?.messages ?? []) {
        if (!m.id || !m.from || !phoneNumberId) continue;
        const name = value?.contacts?.find((c) => c.wa_id === m.from)?.profile?.name ?? "";
        events.push({ phoneNumberId, messageId: m.id, from: m.from, name, input: inboundOf(m) });
      }
    }
  }
  return events;
}

// --- saída: texto, botões (até 3) ou lista (até 10) ---
const clip = (text: string, max: number): string => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);
const BODY_MAX = 1024;
const LIST_MAX = 10;

export function renderMessage(to: string, message: OutMessage, listButton: string): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };
  const options: Option[] = (message.rows ?? []).flat().slice(0, LIST_MAX);
  if (options.length === 0) return { ...base, type: "text", text: { body: message.text, preview_url: true } };
  const body = { text: clip(message.text, BODY_MAX) };
  // Botão não mostra preço: opção com detalhe (item do catálogo) sempre vai em lista.
  if (options.length <= 3 && options.every((o) => !o.detail)) {
    return {
      ...base, type: "interactive",
      interactive: {
        type: "button", body,
        action: { buttons: options.map((o) => ({ type: "reply", reply: { id: o.id, title: clip(o.label, 20) } })) },
      },
    };
  }
  return {
    ...base, type: "interactive",
    interactive: {
      type: "list", body,
      action: {
        button: clip(listButton, 20),
        sections: [{
          rows: options.map((o) => ({
            id: o.id, title: clip(o.label, 24), ...(o.detail ? { description: clip(o.detail, 72) } : {}),
          })),
        }],
      },
    },
  };
}
export function renderTemplate(to: string, name: string, language: string, text: string): Record<string, unknown> {
  return {
    messaging_product: "whatsapp", to, type: "template",
    template: { name, language: { code: language }, components: [{ type: "body", parameters: [{ type: "text", text: clip(text, 1000) }] }] },
  };
}

async function graphCall<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = process.env["WHATSAPP_TOKEN"];
  if (!token) throw new Error("whatsapp-not-configured");
  const res = await fetch(`${graphBase()}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(data.error?.message ?? "whatsapp-error");
  return data;
}
export const whatsappSend = (phoneNumberId: string, payload: Record<string, unknown>): Promise<unknown> =>
  graphCall(`${phoneNumberId}/messages`, { method: "POST", body: JSON.stringify(payload) });
export function whatsappPhone(phoneNumberId: string): Promise<{ display_phone_number?: string; verified_name?: string }> {
  return graphCall(`${encodeURIComponent(phoneNumberId)}?fields=display_phone_number,verified_name`);
}
export const WHATSAPP_WINDOW_MS = 24 * 3600_000;
export const templateLanguage = (locale: string): string => (locale === "pt-BR" ? "pt_BR" : locale);
