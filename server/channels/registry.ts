import { all, db, nowIso, one, run, type ChannelRow, type ChannelType, type ConversationRow, type StoreRow } from "../db.js";
import { textsFor } from "../engine/texts.js";
import type { Transport } from "../engine/types.js";
import { telegramSendMessage } from "../providers.js";
import { storeBotToken } from "./telegram.js";
import {
  renderMessage, renderTemplate, templateLanguage, whatsappSend, WHATSAPP_WINDOW_MS,
} from "./whatsapp.js";

export const publicChannel = (type: ChannelType, row: ChannelRow | undefined) => ({
  type, status: row?.status ?? "disconnected", publicId: row?.public_id ?? "", externalId: row?.external_id ?? "",
});
export const channelSummary = (storeId: number): Record<ChannelType, string> => {
  const rows = all<ChannelRow>("SELECT * FROM channels WHERE store_id = ?", storeId);
  const status = (type: ChannelType) => rows.find((r) => r.type === type)?.status ?? "disconnected";
  return { whatsapp: status("whatsapp"), telegram: status("telegram") };
};
export const channelOf = (storeId: number, type: ChannelType): ChannelRow | undefined =>
  one<ChannelRow>("SELECT * FROM channels WHERE store_id = ? AND type = ?", storeId, type);

export function saveChannel(
  storeId: number, type: ChannelType, fields: { status: string; publicId?: string; externalId?: string },
): void {
  const existing = channelOf(storeId, type);
  if (existing) {
    run("UPDATE channels SET status = ?, public_id = ?, external_id = ? WHERE id = ?",
      fields.status, fields.publicId ?? existing.public_id, fields.externalId ?? existing.external_id, existing.id);
  } else {
    run("INSERT INTO channels (store_id, type, status, public_id, external_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      storeId, type, fields.status, fields.publicId ?? "", fields.externalId ?? "", nowIso());
  }
}

/** Reserva o id do evento: false quando o provedor reenviou algo já processado. */
let claims = 0;
export function claimEvent(storeId: number, channel: ChannelType, eventId: string): boolean {
  if (++claims % 200 === 0) {
    run("DELETE FROM webhook_events WHERE created_at < ?", new Date(Date.now() - 7 * 24 * 3600_000).toISOString());
  }
  const res = db.prepare(
    "INSERT OR IGNORE INTO webhook_events (store_id, channel, event_id, created_at) VALUES (?, ?, ?, ?)",
  ).run(storeId, channel, eventId, nowIso());
  return Number(res.changes) > 0;
}
export function releaseEvent(storeId: number, channel: ChannelType, eventId: string): void {
  run("DELETE FROM webhook_events WHERE store_id = ? AND channel = ? AND event_id = ?", storeId, channel, eventId);
}

export function whatsappTransport(store: StoreRow, channel: ChannelRow, to: string): Transport {
  const label = textsFor(store).menuButton;
  return {
    channel: "whatsapp",
    limited: true,
    async send(message) {
      await whatsappSend(channel.external_id, renderMessage(to, message, label));
    },
  };
}

export type Delivery = "sent" | "no-bot" | "failed" | "window-closed";

/** Mensagem avulsa do painel ou do status do pedido, pelo canal em que o cliente conversa. */
export async function deliverText(
  store: StoreRow, type: ChannelType, chatId: string, text: string,
): Promise<Delivery> {
  if (!chatId) return "no-bot";
  if (type === "telegram") {
    const token = storeBotToken(store);
    if (!token) return "no-bot";
    try {
      await telegramSendMessage(token, chatId, text);
      return "sent";
    } catch {
      return "failed";
    }
  }
  const channel = channelOf(store.id, "whatsapp");
  if (!channel || channel.status === "disconnected" || !channel.external_id) return "no-bot";
  const conv = one<ConversationRow>(
    "SELECT * FROM conversations WHERE store_id = ? AND channel = 'whatsapp' AND chat_id = ?", store.id, chatId);
  const lastInbound = conv?.last_inbound_at ? Date.parse(conv.last_inbound_at) : 0;
  const insideWindow = Date.now() - lastInbound < WHATSAPP_WINDOW_MS;
  const template = process.env["WHATSAPP_STATUS_TEMPLATE"] ?? "";
  if (!insideWindow && !template) return "window-closed";
  try {
    await whatsappSend(channel.external_id, insideWindow
      ? renderMessage(chatId, { text }, "")
      : renderTemplate(chatId, template, templateLanguage(store.locale), text));
    return "sent";
  } catch {
    return "failed";
  }
}
