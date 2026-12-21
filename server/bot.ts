import { Bot, InlineKeyboard, type Context } from "grammy";
import {
  all, nowIso, one, run,
  type CategoryRow, type ConversationRow, type ItemRow, type OrderRow, type StoreRow,
} from "./db.js";
import {
  askOpenRouter, decryptSecret, openRouterConfigured, telegramApiBase, telegramSendMessage,
} from "./providers.js";
import {
  canTransition, cartSubtotal, formatMoney, normalizeLocale, orderTotal, type CartLine, type Locale,
} from "../shared/core.js";
import { tryOrderPaymentLink } from "./billing.js";
import { restockOrder } from "./orders.js";

interface BotState {
  cart: Record<string, number>;
  step: string;
  fulfillment: string;
  address: string;
}
const emptyState = (): BotState => ({ cart: {}, step: "idle", fulfillment: "pickup", address: "" });

const TEXTS = {
  "pt-BR": {
    welcome: (store: string) => `Oi! Atendimento da ${store} por aqui. Escolha no menu ou pergunte qualquer coisa sobre a loja.`,
    catalog: "Catálogo", myOrder: "Pedido", help: "Ajuda", human: "Falar com atendente",
    cart: "Carrinho", checkout: "Finalizar pedido", keepShopping: "Continuar comprando",
    clearCart: "Esvaziar carrinho", delivery: "Entrega", pickup: "Retirada na loja",
    confirm: "Confirmar pedido", cancel: "Cancelar", backMenu: "Voltar ao menu",
    chooseCategory: "Escolha uma categoria:", chooseItem: "Toque num item para colocar no carrinho:",
    emptyCatalog: "O catálogo ainda não tem itens disponíveis. Fale com um atendente para receber ajuda.",
    added: (name: string) => `${name} entrou no carrinho.`,
    cartEmpty: "Carrinho vazio. Abra o catálogo para escolher.",
    unavailable: "Esse item não está disponível agora.",
    outOfStock: "Esse item acabou no estoque.",
    askAddress: "Informe o endereço completo de entrega (rua, número, bairro e referência).",
    addressShort: "O endereço ficou curto demais. Informe rua, número e bairro, por favor.",
    summary: "Confira o pedido:", subtotal: "Subtotal", fee: "Entrega", total: "Total",
    pickupAt: "Retirada na loja", deliverTo: (a: string) => `Entrega em: ${a}`,
    minOrder: (v: string) => `O pedido mínimo da loja é ${v}. Coloque mais um item para fechar o pedido.`,
    orderCreated: (id: number) => `Pedido #${id} recebido! Avisos de status chegam por aqui a cada mudança.`,
    payHere: (url: string) => `Para pagar agora, abra este link: ${url}`,
    payAtStore: "O pagamento é combinado com a loja na entrega ou na retirada.",
    payLinkFailed: "Pedido registrado, mas o link de pagamento não abriu agora. A loja combina o pagamento por aqui.",
    noOrder: "Ainda não há pedido nesta conversa. Abra o catálogo para começar.",
    orderStatus: (id: number, status: string, total: string) => `Pedido #${id}: ${status}. Total ${total}.`,
    helpText: "Catálogo, pedido e dúvidas sobre a loja pelo menu ou por mensagem.",
    aiUnavailable: "A resposta automática está indisponível agora. Quer falar com um atendente da loja?",
    aiUnknown: "Essa informação não está confirmada na loja. Quer falar com um atendente?",
    humanOn: "Pronto, um atendente da loja foi chamado. A resposta chega por aqui mesmo.",
    humanOff: "Atendimento automático ativo de novo. Use o menu ou pergunte por aqui.",
    closed: "A loja pausou os pedidos por agora. O catálogo continua aberto e dúvidas seguem por aqui.",
    cancelMine: "Cancelar este pedido",
    orderCancelledMine: (id: number) => `Pedido #${id} cancelado. Os itens voltaram para o estoque.`,
    cannotCancel: (id: number) => `O pedido #${id} já está em preparo e não pode mais ser cancelado por aqui. Fale com um atendente.`,
    cancelled: "Pedido cancelado por aqui. Carrinho continua guardado.",
    statusNames: { recebido: "recebido", preparando: "preparando", saiu: "saiu para entrega", entregue: "entregue", cancelado: "cancelado" } as Record<string, string>,
    statusUpdate: (id: number, status: string) => `Atualização do pedido #${id}: ${status}.`,
    hours: (h: string) => `Horário da loja: ${h}`,
  },
  en: {
    welcome: (store: string) => `Hi! ${store} support here. Pick from the menu or ask anything about the store.`,
    catalog: "Catalog", myOrder: "Order", help: "Help", human: "Talk to a person",
    cart: "Cart", checkout: "Check out", keepShopping: "Keep shopping",
    clearCart: "Clear cart", delivery: "Delivery", pickup: "Pickup at the store",
    confirm: "Confirm order", cancel: "Cancel", backMenu: "Back to menu",
    chooseCategory: "Choose a category:", chooseItem: "Tap an item to add it to the cart:",
    emptyCatalog: "The catalog has no available items yet. Talk to a person for help.",
    added: (name: string) => `${name} is in the cart.`,
    cartEmpty: "Cart is empty. Open the catalog to choose.",
    unavailable: "That item is not available right now.",
    outOfStock: "That item is out of stock.",
    askAddress: "Send the full delivery address (street, number, district and a reference).",
    addressShort: "That address is too short. Send street, number and district, please.",
    summary: "Check the order:", subtotal: "Subtotal", fee: "Delivery", total: "Total",
    pickupAt: "Pickup at the store", deliverTo: (a: string) => `Deliver to: ${a}`,
    minOrder: (v: string) => `The store minimum order is ${v}. Add one more item to close the order.`,
    orderCreated: (id: number) => `Order #${id} received! Status updates arrive here at every change.`,
    payHere: (url: string) => `To pay now, open this link: ${url}`,
    payAtStore: "Payment is arranged with the store on delivery or pickup.",
    payLinkFailed: "Order registered, but the payment link did not open now. The store will arrange payment here.",
    noOrder: "No order in this conversation yet. Open the catalog to start.",
    orderStatus: (id: number, status: string, total: string) => `Order #${id}: ${status}. Total ${total}.`,
    helpText: "Catalog, orders and store questions through the menu or by message.",
    aiUnavailable: "Automatic answers are unavailable right now. Want to talk to a person from the store?",
    aiUnknown: "That information is not confirmed by the store. Want to talk to a person?",
    humanOn: "Done, a person from the store was called. The reply arrives right here.",
    humanOff: "Automatic service is on again. Use the menu or ask here.",
    closed: "The store paused orders for now. The catalog stays open and questions are still answered here.",
    cancelMine: "Cancel this order",
    orderCancelledMine: (id: number) => `Order #${id} cancelled. The items went back to stock.`,
    cannotCancel: (id: number) => `Order #${id} is already being prepared and cannot be cancelled here. Talk to a person.`,
    cancelled: "Order cancelled here. Cart is still saved.",
    statusNames: { recebido: "received", preparando: "being prepared", saiu: "out for delivery", entregue: "delivered", cancelado: "cancelled" } as Record<string, string>,
    statusUpdate: (id: number, status: string) => `Update on order #${id}: ${status}.`,
    hours: (h: string) => `Store hours: ${h}`,
  },
  es: {
    welcome: (store: string) => `¡Hola! Atención de ${store} por aquí. Elige en el menú o pregunta lo que quieras sobre la tienda.`,
    catalog: "Catálogo", myOrder: "Pedido", help: "Ayuda", human: "Hablar con una persona",
    cart: "Carrito", checkout: "Finalizar pedido", keepShopping: "Seguir comprando",
    clearCart: "Vaciar carrito", delivery: "Envío", pickup: "Retiro en la tienda",
    confirm: "Confirmar pedido", cancel: "Cancelar", backMenu: "Volver al menú",
    chooseCategory: "Elige una categoría:", chooseItem: "Toca un producto para ponerlo en el carrito:",
    emptyCatalog: "El catálogo aún no tiene productos disponibles. Habla con una persona para recibir ayuda.",
    added: (name: string) => `${name} entró en el carrito.`,
    cartEmpty: "Carrito vacío. Abre el catálogo para elegir.",
    unavailable: "Ese producto no está disponible ahora.",
    outOfStock: "Ese producto se acabó en stock.",
    askAddress: "Informa la dirección completa de envío (calle, número, barrio y referencia).",
    addressShort: "La dirección quedó muy corta. Informa calle, número y barrio, por favor.",
    summary: "Revisa el pedido:", subtotal: "Subtotal", fee: "Envío", total: "Total",
    pickupAt: "Retiro en la tienda", deliverTo: (a: string) => `Envío a: ${a}`,
    minOrder: (v: string) => `El pedido mínimo de la tienda es ${v}. Agrega un producto más para cerrar.`,
    orderCreated: (id: number) => `¡Pedido #${id} recibido! Los avisos de estado llegan por aquí en cada cambio.`,
    payHere: (url: string) => `Para pagar ahora, abre este enlace: ${url}`,
    payAtStore: "El pago se acuerda con la tienda en la entrega o el retiro.",
    payLinkFailed: "Pedido registrado, pero el enlace de pago no abrió ahora. La tienda acuerda el pago por aquí.",
    noOrder: "Aún no hay pedido en esta conversación. Abre el catálogo para empezar.",
    orderStatus: (id: number, status: string, total: string) => `Pedido #${id}: ${status}. Total ${total}.`,
    helpText: "Catálogo, pedido y dudas sobre la tienda por el menú o por mensaje.",
    aiUnavailable: "La respuesta automática no está disponible ahora. ¿Quieres hablar con una persona de la tienda?",
    aiUnknown: "Esa información no está confirmada en la tienda. ¿Quieres hablar con una persona?",
    humanOn: "Listo, una persona de la tienda fue llamada. La respuesta llega por aquí mismo.",
    humanOff: "El servicio automático está activo de nuevo. Usa el menú o pregunta por aquí.",
    closed: "La tienda pausó los pedidos por ahora. El catálogo sigue abierto y las dudas se responden por aquí.",
    cancelMine: "Cancelar este pedido",
    orderCancelledMine: (id: number) => `Pedido #${id} cancelado. Los productos volvieron al stock.`,
    cannotCancel: (id: number) => `El pedido #${id} ya está en preparación y no se puede cancelar por aquí. Habla con una persona.`,
    cancelled: "Pedido cancelado por aquí. Carrito sigue guardado.",
    statusNames: { recebido: "recibido", preparando: "preparando", saiu: "salió a entrega", entregue: "entregado", cancelado: "cancelado" } as Record<string, string>,
    statusUpdate: (id: number, status: string) => `Actualización del pedido #${id}: ${status}.`,
    hours: (h: string) => `Horario de la tienda: ${h}`,
  },
} as const;
type Texts = (typeof TEXTS)["pt-BR"];
const textsFor = (store: StoreRow): Texts => TEXTS[normalizeLocale(store.locale)] as Texts;

function loadState(conv: ConversationRow): BotState {
  try {
    const parsed = JSON.parse(conv.state_json) as Partial<BotState>;
    return { ...emptyState(), ...parsed, cart: parsed.cart ?? {} };
  } catch {
    return emptyState();
  }
}
function saveState(conv: ConversationRow, state: BotState): void {
  run("UPDATE conversations SET state_json = ?, last_at = ? WHERE id = ?", JSON.stringify(state), nowIso(), conv.id);
}
export function logMessage(convId: number, direction: string, sender: string, text: string): void {
  run("INSERT INTO messages (conversation_id, direction, sender, text, created_at) VALUES (?, ?, ?, ?, ?)",
    convId, direction, sender, text, nowIso());
  run("UPDATE conversations SET last_at = ? WHERE id = ?", nowIso(), convId);
}
function upsertConversation(store: StoreRow, chatId: string, name: string, username: string): ConversationRow {
  const existing = one<ConversationRow>(
    "SELECT * FROM conversations WHERE store_id = ? AND chat_id = ?", store.id, chatId);
  if (existing) {
    run("UPDATE conversations SET customer_name = ?, username = ?, last_at = ? WHERE id = ?",
      name || existing.customer_name, username || existing.username, nowIso(), existing.id);
    return one<ConversationRow>("SELECT * FROM conversations WHERE id = ?", existing.id) as ConversationRow;
  }
  const id = run(`INSERT INTO conversations (store_id, chat_id, customer_name, username, last_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`, store.id, chatId, name, username, nowIso(), nowIso());
  return one<ConversationRow>("SELECT * FROM conversations WHERE id = ?", id) as ConversationRow;
}
function menuKeyboard(t: Texts): InlineKeyboard {
  return new InlineKeyboard()
    .text(t.catalog, "menu:catalog").text(t.myOrder, "menu:order").row()
    .text(t.help, "menu:help").text(t.human, "menu:human");
}
function cartLines(store: StoreRow, state: BotState): CartLine[] {
  const lines: CartLine[] = [];
  for (const [id, qty] of Object.entries(state.cart)) {
    const item = one<ItemRow>("SELECT * FROM items WHERE id = ? AND store_id = ?", Number(id), store.id);
    if (item && qty > 0) lines.push({ itemId: item.id, name: item.name, priceCents: item.price_cents, qty });
  }
  return lines;
}
function cartText(store: StoreRow, state: BotState, t: Texts): string {
  const lines = cartLines(store, state);
  if (lines.length === 0) return t.cartEmpty;
  const body = lines.map((l) => `${l.qty}× ${l.name} — ${formatMoney(l.priceCents * l.qty, store.locale)}`).join("\n");
  return `${t.cart}\n${body}\n${t.subtotal}: ${formatMoney(cartSubtotal(lines), store.locale)}`;
}
function cartKeyboard(state: BotState, t: Texts): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const id of Object.keys(state.cart)) {
    kb.text("−", `dec:${id}`).text("+", `inc:${id}`).row();
  }
  return kb.text(t.checkout, "menu:checkout").row()
    .text(t.keepShopping, "menu:catalog").text(t.clearCart, "menu:clear");
}

async function reply(ctx: Context, conv: ConversationRow, text: string, kb?: InlineKeyboard): Promise<void> {
  logMessage(conv.id, "out", "bot", text);
  await ctx.reply(text, kb ? { reply_markup: kb } : undefined);
}

async function showCatalog(ctx: Context, store: StoreRow, conv: ConversationRow, t: Texts): Promise<void> {
  const categories = all<CategoryRow>(
    `SELECT c.* FROM categories c WHERE c.store_id = ?
     AND EXISTS (SELECT 1 FROM items i WHERE i.category_id = c.id AND i.available = 1)
     ORDER BY c.sort, c.name`, store.id);
  const loose = all<ItemRow>(
    "SELECT * FROM items WHERE store_id = ? AND category_id IS NULL AND available = 1 ORDER BY name", store.id);
  if (categories.length === 0 && loose.length === 0) {
    await reply(ctx, conv, t.emptyCatalog, new InlineKeyboard().text(t.human, "menu:human"));
    return;
  }
  if (categories.length > 0 && loose.length === 0) {
    const kb = new InlineKeyboard();
    for (const cat of categories) kb.text(cat.name, `cat:${cat.id}`).row();
    await reply(ctx, conv, t.chooseCategory, kb);
    return;
  }
  await showItems(ctx, store, conv, t, loose);
}
async function showItems(
  ctx: Context, store: StoreRow, conv: ConversationRow, t: Texts, items: ItemRow[],
): Promise<void> {
  const kb = new InlineKeyboard();
  for (const item of items) {
    const stock = item.stock === 0 ? " · 0" : "";
    kb.text(`${item.name} · ${formatMoney(item.price_cents, store.locale)}${stock}`, `item:${item.id}`).row();
  }
  kb.text(t.cart, "menu:cart").text(t.backMenu, "menu:home");
  await reply(ctx, conv, t.chooseItem, kb);
}

async function showSummary(
  ctx: Context, store: StoreRow, conv: ConversationRow, state: BotState, t: Texts,
): Promise<void> {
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
  saveState(conv, state);
  await reply(ctx, conv, text, new InlineKeyboard().text(t.confirm, "menu:confirm").row().text(t.cancel, "menu:cancel"));
}

async function confirmOrder(
  ctx: Context, store: StoreRow, conv: ConversationRow, state: BotState, t: Texts,
): Promise<void> {
  if (store.paused === 1) { await reply(ctx, conv, t.closed, menuKeyboard(t)); return; }
  const lines = cartLines(store, state);
  if (lines.length === 0) { await reply(ctx, conv, t.cartEmpty, menuKeyboard(t)); return; }
  for (const line of lines) {
    const item = one<ItemRow>("SELECT * FROM items WHERE id = ?", line.itemId) as ItemRow;
    if (item.available !== 1) { await reply(ctx, conv, `${line.name}: ${t.unavailable}`, menuKeyboard(t)); return; }
    if (item.stock >= 0 && item.stock < line.qty) { await reply(ctx, conv, `${line.name}: ${t.outOfStock}`, menuKeyboard(t)); return; }
  }
  const subtotal = cartSubtotal(lines);
  if (subtotal < store.min_order_cents) {
    await reply(ctx, conv, t.minOrder(formatMoney(store.min_order_cents, store.locale)),
      new InlineKeyboard().text(t.catalog, "menu:catalog"));
    return;
  }
  const fee = state.fulfillment === "delivery" ? store.delivery_fee_cents : 0;
  const total = orderTotal(subtotal, store.delivery_fee_cents, state.fulfillment);
  const orderId = run(`INSERT INTO orders
    (store_id, conversation_id, chat_id, customer_name, fulfillment, address,
     subtotal_cents, fee_cents, total_cents, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    store.id, conv.id, conv.chat_id, conv.customer_name, state.fulfillment,
    state.fulfillment === "delivery" ? state.address : "", subtotal, fee, total, nowIso(), nowIso());
  for (const line of lines) {
    run("INSERT INTO order_items (order_id, item_id, name, price_cents, qty) VALUES (?, ?, ?, ?, ?)",
      orderId, line.itemId, line.name, line.priceCents, line.qty);
    run("UPDATE items SET stock = stock - ? WHERE id = ? AND stock >= 0", line.qty, line.itemId);
  }
  run("UPDATE conversations SET unread = unread + 1 WHERE id = ?", conv.id);
  const fresh = emptyState();
  saveState(conv, fresh);
  await reply(ctx, conv, `${t.orderCreated(orderId)}\n${t.total}: ${formatMoney(total, store.locale)}`, menuKeyboard(t));
  const order = one<OrderRow>("SELECT * FROM orders WHERE id = ?", orderId) as OrderRow;
  const link = await tryOrderPaymentLink(order);
  if (link.url) await reply(ctx, conv, t.payHere(link.url));
  else if (link.configured) await reply(ctx, conv, t.payLinkFailed);
  else await reply(ctx, conv, t.payAtStore);
}

function faqContext(store: StoreRow): string {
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

async function answerQuestion(
  ctx: Context, store: StoreRow, conv: ConversationRow, question: string, t: Texts,
): Promise<void> {
  const humanKb = new InlineKeyboard().text(t.human, "menu:human").text(t.catalog, "menu:catalog");
  if (!openRouterConfigured()) {
    await reply(ctx, conv, t.aiUnavailable, humanKb);
    return;
  }
  const system =
    "Você responde clientes de uma loja no Telegram, em primeira pessoa do plural da loja, de forma curta. " +
    "Use SOMENTE o contexto abaixo. Nunca invente preço, estoque, horário ou prazo. " +
    "Se a resposta não estiver no contexto, diga que não tem essa informação confirmada e ofereça falar com um atendente. " +
    `Responda no idioma ${store.locale}.\n\n${faqContext(store)}`;
  try {
    const answer = await askOpenRouter(system, question);
    logMessage(conv.id, "out", "ai", answer);
    await ctx.reply(answer, { reply_markup: humanKb });
  } catch {
    await reply(ctx, conv, t.aiUnavailable, humanKb);
  }
}

export async function handleTelegramUpdate(store: StoreRow, token: string, update: unknown): Promise<void> {
  const t = textsFor(store);
  const bot = new Bot(token, { client: { apiRoot: telegramApiBase() } });
  const convOf = (ctx: Context): ConversationRow => upsertConversation(
    store, String(ctx.chat?.id ?? ""), ctx.from?.first_name ?? "", ctx.from?.username ?? "");

  bot.command(["start", "inicio"], async (ctx) => {
    const conv = convOf(ctx);
    logMessage(conv.id, "in", "customer", "/start");
    const extra = store.hours ? `\n${t.hours(store.hours)}` : "";
    await reply(ctx, conv, `${t.welcome(store.name)}${extra}`, menuKeyboard(t));
  });
  bot.command(["catalogo", "catalog"], async (ctx) => {
    const conv = convOf(ctx);
    logMessage(conv.id, "in", "customer", "/catalogo");
    await showCatalog(ctx, store, conv, t);
  });
  bot.command(["pedido", "order"], async (ctx) => {
    const conv = convOf(ctx);
    logMessage(conv.id, "in", "customer", "/pedido");
    await showLastOrder(ctx, store, conv, t);
  });
  bot.command(["ajuda", "help"], async (ctx) => {
    const conv = convOf(ctx);
    logMessage(conv.id, "in", "customer", "/ajuda");
    await reply(ctx, conv, t.helpText, menuKeyboard(t));
  });
  bot.command(["atendente", "human"], async (ctx) => {
    const conv = convOf(ctx);
    logMessage(conv.id, "in", "customer", "/atendente");
    await requestHuman(ctx, conv, t);
  });

  bot.on("callback_query:data", async (ctx) => {
    const conv = convOf(ctx);
    const data = ctx.callbackQuery.data;
    const state = loadState(conv);
    await ctx.answerCallbackQuery().catch(() => undefined);
    if (data === "menu:home") await reply(ctx, conv, t.welcome(store.name), menuKeyboard(t));
    else if (data === "menu:catalog") await showCatalog(ctx, store, conv, t);
    else if (data === "menu:order") await showLastOrder(ctx, store, conv, t);
    else if (data === "menu:help") await reply(ctx, conv, t.helpText, menuKeyboard(t));
    else if (data === "menu:human") await requestHuman(ctx, conv, t);
    else if (data === "menu:cart") await reply(ctx, conv, cartText(store, state, t), cartKeyboard(state, t));
    else if (data === "menu:clear") {
      state.cart = {}; saveState(conv, state);
      await reply(ctx, conv, t.cartEmpty, menuKeyboard(t));
    } else if (data === "menu:checkout") {
      if (store.paused === 1) await reply(ctx, conv, t.closed, menuKeyboard(t));
      else if (cartLines(store, state).length === 0) await reply(ctx, conv, t.cartEmpty, menuKeyboard(t));
      else await reply(ctx, conv, cartText(store, state, t),
        new InlineKeyboard().text(t.delivery, "ful:delivery").row().text(t.pickup, "ful:pickup"));
    } else if (data === "ful:delivery" || data === "ful:pickup") {
      state.fulfillment = data === "ful:delivery" ? "delivery" : "pickup";
      if (state.fulfillment === "delivery") {
        state.step = "address"; saveState(conv, state);
        await reply(ctx, conv, t.askAddress);
      } else {
        saveState(conv, state);
        await showSummary(ctx, store, conv, state, t);
      }
    } else if (data === "menu:confirm") await confirmOrder(ctx, store, conv, state, t);
    else if (data === "menu:cancel") {
      state.step = "idle"; saveState(conv, state);
      await reply(ctx, conv, t.cancelled, menuKeyboard(t));
    } else if (data.startsWith("ord:cancel:")) {
      await cancelOwnOrder(ctx, store, conv, Number(data.slice(11)), t);
    } else if (data.startsWith("cat:")) {
      const items = all<ItemRow>(
        "SELECT * FROM items WHERE store_id = ? AND category_id = ? AND available = 1 ORDER BY name",
        store.id, Number(data.slice(4)));
      await showItems(ctx, store, conv, t, items);
    } else if (data.startsWith("item:") || data.startsWith("inc:") || data.startsWith("dec:")) {
      const [kind, rawId] = data.split(":");
      const item = one<ItemRow>("SELECT * FROM items WHERE id = ? AND store_id = ?", Number(rawId), store.id);
      if (!item || item.available !== 1) { await reply(ctx, conv, t.unavailable, menuKeyboard(t)); return; }
      const current = state.cart[String(item.id)] ?? 0;
      if (kind === "dec") {
        if (current <= 1) delete state.cart[String(item.id)];
        else state.cart[String(item.id)] = current - 1;
      } else {
        if (item.stock >= 0 && current + 1 > item.stock) {
          await reply(ctx, conv, t.outOfStock, cartKeyboard(state, t));
          return;
        }
        state.cart[String(item.id)] = current + 1;
      }
      saveState(conv, state);
      const note = kind === "item" && item.description ? `${item.description}\n` : "";
      await reply(ctx, conv, `${note}${t.added(item.name)}\n${cartText(store, state, t)}`, cartKeyboard(state, t));
    }
  });

  bot.on("message:text", async (ctx) => {
    const conv = convOf(ctx);
    const text = ctx.message.text.trim();
    if (text.startsWith("/")) {
      // Real Telegram updates carry a bot_command entity and the command
      // handlers above already ran; dispatch here only as a fallback.
      const hasEntity = (ctx.message.entities ?? []).some((e) => e.type === "bot_command");
      if (hasEntity) return;
      const command = text.slice(1).split(/[\s@]/)[0]?.toLowerCase() ?? "";
      logMessage(conv.id, "in", "customer", text);
      if (command === "start" || command === "inicio") {
        const extra = store.hours ? `\n${t.hours(store.hours)}` : "";
        await reply(ctx, conv, `${t.welcome(store.name)}${extra}`, menuKeyboard(t));
      } else if (command === "catalogo" || command === "catalog") await showCatalog(ctx, store, conv, t);
      else if (command === "pedido" || command === "order") await showLastOrder(ctx, store, conv, t);
      else if (command === "ajuda" || command === "help") await reply(ctx, conv, t.helpText, menuKeyboard(t));
      else if (command === "atendente" || command === "human") await requestHuman(ctx, conv, t);
      return;
    }
    logMessage(conv.id, "in", "customer", text);
    const fresh = one<ConversationRow>("SELECT * FROM conversations WHERE id = ?", conv.id) as ConversationRow;
    if (fresh.mode === "human") {
      run("UPDATE conversations SET unread = unread + 1 WHERE id = ?", conv.id);
      return;
    }
    const state = loadState(fresh);
    if (state.step === "address") {
      if (text.length < 10) { await reply(ctx, conv, t.addressShort); return; }
      state.address = text;
      saveState(conv, state);
      await showSummary(ctx, store, conv, state, t);
      return;
    }
    if (/atendente|humano|human|persona/i.test(text)) { await requestHuman(ctx, conv, t); return; }
    await answerQuestion(ctx, store, conv, text, t);
  });

  await bot.init();
  await bot.handleUpdate(update as Parameters<Bot["handleUpdate"]>[0]);
}

async function showLastOrder(ctx: Context, store: StoreRow, conv: ConversationRow, t: Texts): Promise<void> {
  const order = one<OrderRow>(
    "SELECT * FROM orders WHERE store_id = ? AND chat_id = ? ORDER BY id DESC LIMIT 1", store.id, conv.chat_id);
  if (!order) { await reply(ctx, conv, t.noOrder, menuKeyboard(t)); return; }
  const status = t.statusNames[order.status] ?? order.status;
  const kb = menuKeyboard(t);
  if (order.status === "recebido") kb.row().text(t.cancelMine, `ord:cancel:${order.id}`);
  await reply(ctx, conv, t.orderStatus(order.id, status, formatMoney(order.total_cents, store.locale)), kb);
}
async function cancelOwnOrder(
  ctx: Context, store: StoreRow, conv: ConversationRow, orderId: number, t: Texts,
): Promise<void> {
  const order = one<OrderRow>(
    "SELECT * FROM orders WHERE id = ? AND store_id = ? AND chat_id = ?", orderId, store.id, conv.chat_id);
  if (!order) { await reply(ctx, conv, t.noOrder, menuKeyboard(t)); return; }
  if (!canTransition(order.status, "cancelado") || order.status !== "recebido") {
    await reply(ctx, conv, t.cannotCancel(order.id), menuKeyboard(t));
    return;
  }
  run("UPDATE orders SET status = 'cancelado', updated_at = ? WHERE id = ?", nowIso(), order.id);
  restockOrder(order.id);
  run("UPDATE conversations SET unread = unread + 1 WHERE id = ?", conv.id);
  await reply(ctx, conv, t.orderCancelledMine(order.id), menuKeyboard(t));
}
async function requestHuman(ctx: Context, conv: ConversationRow, t: Texts): Promise<void> {
  run("UPDATE conversations SET mode = 'human', unread = unread + 1 WHERE id = ?", conv.id);
  await reply(ctx, conv, t.humanOn);
}

export function storeBotToken(store: StoreRow): string | null {
  if (!store.bot_token_enc) return null;
  try {
    return decryptSecret(store.bot_token_enc);
  } catch {
    return null;
  }
}
export async function notifyCustomer(
  store: StoreRow, chatId: string, text: string,
): Promise<"sent" | "no-bot" | "failed"> {
  const token = storeBotToken(store);
  if (!token || !chatId) return "no-bot";
  try {
    await telegramSendMessage(token, chatId, text);
    return "sent";
  } catch {
    return "failed";
  }
}
export function orderStatusMessage(store: StoreRow, order: OrderRow): string {
  const t = textsFor(store);
  return t.statusUpdate(order.id, t.statusNames[order.status] ?? order.status);
}
export function humanOffMessage(store: StoreRow): string {
  return textsFor(store).humanOff;
}
export type { Locale };
