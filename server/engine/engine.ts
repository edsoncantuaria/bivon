import { nowIso, one, run, type ChannelRow, type ConversationRow, type ItemRow, type OrderRow, type StoreRow } from "../db.js";
import { canTransition, cartSubtotal, formatMoney, orderTotal } from "../../shared/core.js";
import { tryOrderPaymentLink } from "../billing.js";
import { restockOrder } from "../orders.js";
import { textsFor, type Texts } from "./texts.js";
import type { Identity, Inbound, Option, OutMessage, Transport } from "./types.js";
import {
  cartLines, cartText, loadState, logMessage, refreshConversation, saveState, upsertConversation, availableItems,
  type BotState,
} from "./state.js";
import { cartView, categoriesView, itemsView, lineView, menuRows } from "./views.js";
import { aiAnswer } from "./faq.js";
import { emitEcosystemEvent } from "../ecosystem.js";

interface Ctx { store: StoreRow; conv: ConversationRow; t: Texts; tr: Transport; closed: boolean }

export const COMMANDS: Record<string, string> = {
  start: "menu:home", inicio: "menu:home", catalogo: "menu:catalog", catalog: "menu:catalog",
  pedido: "menu:order", order: "menu:order", ajuda: "menu:help", help: "menu:help",
  atendente: "menu:human", human: "menu:human",
};
/** Palavras soltas que fazem o papel dos comandos (o WhatsApp não tem /comandos). */
const KEYWORDS: [RegExp, string][] = [
  [/^(oi|olá|ola|hi|hello|hola|menu|start|início|inicio)\W*$/i, "menu:home"],
  [/^(catálogo|catalogo|cardápio|cardapio|catalog|menú)\W*$/i, "menu:catalog"],
  [/^(pedido|order|mi pedido)\W*$/i, "menu:order"],
  [/^(carrinho|cart|carrito)\W*$/i, "menu:cart"],
  [/^(ajuda|help|ayuda)\W*$/i, "menu:help"],
];
const HUMAN_WORDS = /atendente|humano|human|persona/i;

async function say(ctx: Ctx, text: string, rows?: Option[][]): Promise<void> {
  logMessage(ctx.conv.id, "out", "bot", text);
  await ctx.tr.send(rows ? { text, rows } : { text });
}
const sayView = (ctx: Ctx, view: OutMessage): Promise<void> => say(ctx, view.text, view.rows);
const home = (ctx: Ctx) => {
  const extra = ctx.store.hours ? `\n${ctx.t.hours(ctx.store.hours)}` : "";
  return say(ctx, `${ctx.t.welcome(ctx.store.name)}${extra}`, menuRows(ctx.t));
};

async function showCatalog(ctx: Ctx, page = 0): Promise<void> {
  const view = categoriesView(ctx.store, ctx.t, ctx.tr, page);
  if (!view) await say(ctx, ctx.t.emptyCatalog, [[{ id: "menu:human", label: ctx.t.human }]]);
  else await sayView(ctx, view);
}

async function showSummary(ctx: Ctx, state: BotState): Promise<void> {
  const { store, t } = ctx;
  const lines = cartLines(store, state);
  const subtotal = cartSubtotal(lines);
  const fee = state.fulfillment === "delivery" ? store.delivery_fee_cents : 0;
  const total = orderTotal(subtotal, store.delivery_fee_cents, state.fulfillment);
  const body = lines.map((l) => `${l.qty}× ${l.name} — ${formatMoney(l.priceCents * l.qty, store.locale)}`).join("\n");
  const where = state.fulfillment === "delivery" ? t.deliverTo(state.address) : t.pickupAt;
  const text = `${t.summary}\n${body}\n${where}\n${t.subtotal}: ${formatMoney(subtotal, store.locale)}` +
    (fee > 0 ? `\n${t.fee}: ${formatMoney(fee, store.locale)}` : "") +
    `\n${t.total}: ${formatMoney(total, store.locale)}`;
  state.step = "confirm";
  saveState(ctx.conv, state);
  await say(ctx, text, [[{ id: "menu:confirm", label: t.confirm }], [{ id: "menu:cancel", label: t.cancel }]]);
}

async function confirmOrder(ctx: Ctx, state: BotState): Promise<void> {
  const { store, conv, t } = ctx;
  const menu = menuRows(t);
  if (ctx.closed) { await say(ctx, t.closed, menu); return; }
  const lines = cartLines(store, state);
  if (lines.length === 0) { await say(ctx, t.cartEmpty, menu); return; }
  for (const line of lines) {
    const item = one<ItemRow>("SELECT * FROM items WHERE id = ?", line.itemId) as ItemRow;
    if (item.available !== 1) { await say(ctx, `${line.name}: ${t.unavailable}`, menu); return; }
    if (item.stock >= 0 && item.stock < line.qty) { await say(ctx, `${line.name}: ${t.outOfStock}`, menu); return; }
  }
  const subtotal = cartSubtotal(lines);
  if (subtotal < store.min_order_cents) {
    await say(ctx, t.minOrder(formatMoney(store.min_order_cents, store.locale)), [[{ id: "menu:catalog", label: t.catalog }]]);
    return;
  }
  const fee = state.fulfillment === "delivery" ? store.delivery_fee_cents : 0;
  const total = orderTotal(subtotal, store.delivery_fee_cents, state.fulfillment);
  const orderId = run(`INSERT INTO orders
    (store_id, conversation_id, chat_id, channel, customer_name, fulfillment, address,
     subtotal_cents, fee_cents, total_cents, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    store.id, conv.id, conv.chat_id, conv.channel, conv.customer_name, state.fulfillment,
    state.fulfillment === "delivery" ? state.address : "", subtotal, fee, total, nowIso(), nowIso());
  for (const line of lines) {
    run("INSERT INTO order_items (order_id, item_id, name, price_cents, qty) VALUES (?, ?, ?, ?, ?)",
      orderId, line.itemId, line.name, line.priceCents, line.qty);
    run("UPDATE items SET stock = stock - ? WHERE id = ? AND stock >= 0", line.qty, line.itemId);
  }
  run("UPDATE conversations SET unread = unread + 1 WHERE id = ?", conv.id);
  saveState(conv, { cart: {}, step: "idle", fulfillment: "pickup", address: "" });
  void emitEcosystemEvent("order.created", { orderId, storeId: store.id, channel: conv.channel, customerName: conv.customer_name, totalCents: total, fulfillment: state.fulfillment });
  await say(ctx, `${t.orderCreated(orderId)}\n${t.total}: ${formatMoney(total, store.locale)}`, menu);
  const order = one<OrderRow>("SELECT * FROM orders WHERE id = ?", orderId) as OrderRow;
  const link = await tryOrderPaymentLink(order);
  if (link.url) await say(ctx, t.payHere(link.url));
  else if (link.configured) await say(ctx, t.payLinkFailed);
  else await say(ctx, t.payAtStore);
}

async function showLastOrder(ctx: Ctx): Promise<void> {
  const { store, conv, t } = ctx;
  const order = one<OrderRow>(
    "SELECT * FROM orders WHERE store_id = ? AND channel = ? AND chat_id = ? ORDER BY id DESC LIMIT 1",
    store.id, conv.channel, conv.chat_id);
  if (!order) { await say(ctx, t.noOrder, menuRows(t)); return; }
  const status = t.statusNames[order.status] ?? order.status;
  const rows = menuRows(t);
  if (order.status === "recebido") rows.push([{ id: `ord:cancel:${order.id}`, label: t.cancelMine }]);
  await say(ctx, t.orderStatus(order.id, status, formatMoney(order.total_cents, store.locale)), rows);
}
async function cancelOwnOrder(ctx: Ctx, orderId: number): Promise<void> {
  const { store, conv, t } = ctx;
  const order = one<OrderRow>(
    "SELECT * FROM orders WHERE id = ? AND store_id = ? AND channel = ? AND chat_id = ?",
    orderId, store.id, conv.channel, conv.chat_id);
  if (!order) { await say(ctx, t.noOrder, menuRows(t)); return; }
  if (!canTransition(order.status, "cancelado") || order.status !== "recebido") {
    await say(ctx, t.cannotCancel(order.id), menuRows(t));
    return;
  }
  run("UPDATE orders SET status = 'cancelado', updated_at = ? WHERE id = ?", nowIso(), order.id);
  restockOrder(order.id);
  run("UPDATE conversations SET unread = unread + 1 WHERE id = ?", conv.id);
  await say(ctx, t.orderCancelledMine(order.id), menuRows(t));
}
async function requestHuman(ctx: Ctx): Promise<void> {
  run("UPDATE conversations SET mode = 'human', unread = unread + 1 WHERE id = ?", ctx.conv.id);
  await say(ctx, ctx.t.humanOn);
}
async function answerQuestion(ctx: Ctx, question: string): Promise<void> {
  const { t } = ctx;
  const rows = [[{ id: "menu:human", label: t.human }, { id: "menu:catalog", label: t.catalog }]];
  try {
    const answer = await aiAnswer(ctx.store, ctx.conv.channel, question);
    logMessage(ctx.conv.id, "out", "ai", answer);
    await ctx.tr.send({ text: answer, rows });
  } catch {
    await say(ctx, t.aiUnavailable, rows);
  }
}

async function changeCart(ctx: Ctx, state: BotState, kind: string, itemId: number): Promise<void> {
  const { store, t } = ctx;
  const item = one<ItemRow>("SELECT * FROM items WHERE id = ? AND store_id = ?", itemId, store.id);
  if (!item || item.available !== 1) { await say(ctx, t.unavailable, menuRows(t)); return; }
  const key = String(item.id);
  const current = state.cart[key] ?? 0;
  if (kind === "dec") {
    if (current <= 1) delete state.cart[key];
    else state.cart[key] = current - 1;
  } else {
    if (item.stock >= 0 && current + 1 > item.stock) {
      await sayView(ctx, { ...cartView(store, state, t, ctx.tr), text: t.outOfStock });
      return;
    }
    state.cart[key] = current + 1;
  }
  saveState(ctx.conv, state);
  if (ctx.tr.limited && kind !== "dec" && state.cart[key]) {
    await say(ctx, `${t.added(item.name)}\n${cartText(store, state, t)}`, lineView(store, state, item.id, t).rows);
    return;
  }
  const note = kind === "item" && item.description ? `${item.description}\n` : "";
  const view = cartView(store, state, t, ctx.tr);
  await say(ctx, `${note}${t.added(item.name)}\n${view.text}`, view.rows);
}

async function onAction(ctx: Ctx, data: string): Promise<void> {
  const { store, conv, t, tr } = ctx;
  const state = loadState(conv);
  const menu = menuRows(t);
  if (data === "menu:home") await say(ctx, t.welcome(store.name), menu);
  else if (data === "menu:catalog") await showCatalog(ctx);
  else if (data === "menu:order") await showLastOrder(ctx);
  else if (data === "menu:help") await say(ctx, t.helpText, menu);
  else if (data === "menu:human") await requestHuman(ctx);
  else if (data === "menu:cart") await sayView(ctx, cartView(store, state, t, tr));
  else if (data === "menu:clear") {
    state.cart = {}; saveState(conv, state);
    await say(ctx, t.cartEmpty, menu);
  } else if (data === "menu:checkout") {
    if (ctx.closed) await say(ctx, t.closed, menu);
    else if (cartLines(store, state).length === 0) await say(ctx, t.cartEmpty, menu);
    else await say(ctx, cartText(store, state, t),
      [[{ id: "ful:delivery", label: t.delivery }], [{ id: "ful:pickup", label: t.pickup }]]);
  } else if (data === "ful:delivery" || data === "ful:pickup") {
    state.fulfillment = data === "ful:delivery" ? "delivery" : "pickup";
    if (state.fulfillment === "delivery") {
      state.step = "address"; saveState(conv, state);
      await say(ctx, t.askAddress);
    } else {
      saveState(conv, state);
      await showSummary(ctx, state);
    }
  } else if (data === "menu:confirm") await confirmOrder(ctx, state);
  else if (data === "menu:cancel") {
    state.step = "idle"; saveState(conv, state);
    await say(ctx, t.cancelled, menu);
  } else if (data.startsWith("ord:cancel:")) await cancelOwnOrder(ctx, Number(data.slice(11)));
  else if (data.startsWith("cats:")) await showCatalog(ctx, Number(data.slice(5)) || 0);
  else if (data.startsWith("cat:")) {
    const items = availableItems(store.id, "AND category_id = ?", Number(data.slice(4)));
    await sayView(ctx, itemsView(store, t, tr, items, data, 0));
  } else if (data.startsWith("page:")) {
    const rest = data.slice(5);
    const cut = rest.lastIndexOf(":");
    const source = rest.slice(0, cut);
    const items = source === "loose"
      ? availableItems(store.id, "AND category_id IS NULL")
      : availableItems(store.id, "AND category_id = ?", Number(source.slice(4)));
    await sayView(ctx, itemsView(store, t, tr, items, source, Number(rest.slice(cut + 1)) || 0));
  } else if (data.startsWith("line:")) await sayView(ctx, lineView(store, state, Number(data.slice(5)), t));
  else if (/^(item|inc|dec):/.test(data)) {
    const [kind, rawId] = data.split(":");
    await changeCart(ctx, state, kind ?? "item", Number(rawId));
  }
}

async function onText(ctx: Ctx, text: string, isNew: boolean): Promise<void> {
  const { conv, t } = ctx;
  logMessage(conv.id, "in", "customer", text);
  const fresh = refreshConversation(conv.id);
  if (fresh.mode === "human") {
    run("UPDATE conversations SET unread = unread + 1 WHERE id = ?", conv.id);
    return;
  }
  const state = loadState(fresh);
  if (state.step === "address") {
    if (text.length < 10) { await say(ctx, t.addressShort); return; }
    state.address = text;
    saveState(conv, state);
    await showSummary(ctx, state);
    return;
  }
  const keyword = KEYWORDS.find(([pattern]) => pattern.test(text));
  if (keyword) { await onAction(ctx, keyword[1]); return; }
  if (isNew) await home(ctx);
  if (HUMAN_WORDS.test(text)) { await requestHuman(ctx); return; }
  await answerQuestion(ctx, text);
}

/** Entrada única dos canais: traduz o evento neutro em conversa, pedido e resposta. */
export async function handleInbound(
  store: StoreRow, channel: ChannelRow | undefined, tr: Transport, who: Identity, input: Inbound,
): Promise<void> {
  const { conv, isNew } = upsertConversation(store, tr.channel, who);
  const ctx: Ctx = {
    store, conv, t: textsFor(store), tr, closed: store.paused === 1 || channel?.status === "paused",
  };
  if (input.kind === "command") {
    logMessage(conv.id, "in", "customer", `/${input.value}`);
    const action = COMMANDS[input.value];
    if (action === "menu:home") await home(ctx);
    else if (action) await onAction(ctx, action);
  } else if (input.kind === "action") await onAction(ctx, input.value);
  else await onText(ctx, input.value, isNew);
}
