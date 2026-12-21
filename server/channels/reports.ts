import { all, type ChannelType } from "../db.js";

export interface ChannelStats {
  channel: ChannelType; conversations: number; orders: number; deliveredCents: number; conversionPct: number;
}
/** Conversas, pedidos (sem cancelados), receita entregue e conversão (conversas com pedido / conversas). */
export function channelStats(storeId: number): ChannelStats[] {
  const convs = all<{ channel: ChannelType; n: number }>(
    "SELECT channel, COUNT(*) AS n FROM conversations WHERE store_id = ? GROUP BY channel", storeId);
  const orders = all<{ channel: ChannelType; n: number; delivered: number; buyers: number }>(
    `SELECT channel, COUNT(*) AS n,
            COALESCE(SUM(CASE WHEN status = 'entregue' THEN total_cents END), 0) AS delivered,
            COUNT(DISTINCT conversation_id) AS buyers
     FROM orders WHERE store_id = ? AND status <> 'cancelado' GROUP BY channel`, storeId);
  const types = new Set<ChannelType>(["whatsapp", "telegram"]);
  for (const row of [...convs, ...orders]) types.add(row.channel);
  return [...types].map((channel) => {
    const c = convs.find((r) => r.channel === channel)?.n ?? 0;
    const o = orders.find((r) => r.channel === channel);
    return {
      channel, conversations: c, orders: o?.n ?? 0, deliveredCents: o?.delivered ?? 0,
      conversionPct: c > 0 ? Math.round(((o?.buyers ?? 0) / c) * 100) : 0,
    };
  });
}
