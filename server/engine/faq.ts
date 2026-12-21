import { all, type ItemRow, type StoreRow } from "../db.js";
import { formatMoney } from "../../shared/core.js";
import { askOpenRouter, openRouterConfigured } from "../providers.js";

/** Catálogo e FAQ da loja: a única fonte que a IA pode usar, igual para todos os canais. */
export function faqContext(store: StoreRow): string {
  const items = all<ItemRow>("SELECT * FROM items WHERE store_id = ? ORDER BY name", store.id);
  const faqs = all<{ question: string; answer: string }>(
    "SELECT question, answer FROM faqs WHERE store_id = ? ORDER BY id", store.id);
  const catalog = items.map((i) =>
    `- ${i.name}: ${formatMoney(i.price_cents, store.locale)}; ` +
    `${i.available === 1 ? "disponível" : "indisponível"}; estoque: ${i.stock < 0 ? "não controlado" : i.stock}` +
    (i.description ? `; ${i.description}` : "")).join("\n");
  const faqText = faqs.map((f) => `P: ${f.question}\nR: ${f.answer}`).join("\n");
  return [
    `Loja: ${store.name}. ${store.description}`,
    store.hours ? `Horário: ${store.hours}` : "",
    `Taxa de entrega: ${formatMoney(store.delivery_fee_cents, store.locale)}. ` +
      `Pedido mínimo: ${formatMoney(store.min_order_cents, store.locale)}.`,
    `Catálogo (única fonte de preço e estoque):\n${catalog || "(vazio)"}`,
    faqText ? `Perguntas frequentes da loja:\n${faqText}` : "",
  ].filter(Boolean).join("\n\n");
}

const CHANNEL_LABEL = { telegram: "Telegram", whatsapp: "WhatsApp" } as const;

/** Resposta da IA ancorada no catálogo/FAQ; lança se o provedor faltar ou falhar. */
export async function aiAnswer(store: StoreRow, channel: keyof typeof CHANNEL_LABEL, question: string): Promise<string> {
  if (!openRouterConfigured()) throw new Error("ai-not-configured");
  const system =
    `Você responde clientes de uma loja no ${CHANNEL_LABEL[channel]}, em primeira pessoa do plural da loja, de forma curta. ` +
    "Use SOMENTE o contexto abaixo. Nunca invente preço, estoque, horário ou prazo. " +
    "Se a resposta não estiver no contexto, diga que não tem essa informação confirmada e ofereça falar com um atendente. " +
    `Responda no idioma ${store.locale}.\n\n${faqContext(store)}`;
  return askOpenRouter(system, question);
}
