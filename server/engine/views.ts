import { all, type CategoryRow, type ItemRow, type StoreRow } from "../db.js";
import { formatMoney } from "../../shared/core.js";
import type { Option, OutMessage, Transport } from "./types.js";
import type { Texts } from "./texts.js";
import { availableItems, cartLines, cartText, type BotState } from "./state.js";

/** Linhas por página em canais com limite de 10 opções: 6 itens + anterior/próxima + carrinho + voltar. */
const LIMITED_PAGE = 6;
const opt = (id: string, label: string, detail?: string): Option => (detail ? { id, label, detail } : { id, label });

export function menuRows(t: Texts): Option[][] {
  return [[opt("menu:catalog", t.catalog), opt("menu:order", t.myOrder)],
    [opt("menu:help", t.help), opt("menu:human", t.human)]];
}

function pageNav(prefix: string, page: number, pages: number, t: Texts): Option[] {
  const nav: Option[] = [];
  if (page > 0) nav.push(opt(`${prefix}:${page - 1}`, t.prev));
  if (page < pages - 1) nav.push(opt(`${prefix}:${page + 1}`, t.next));
  return nav;
}

export function categoriesView(store: StoreRow, t: Texts, tr: Transport, page = 0): OutMessage | null {
  const categories = all<CategoryRow>(
    `SELECT c.* FROM categories c WHERE c.store_id = ?
     AND EXISTS (SELECT 1 FROM items i WHERE i.category_id = c.id AND i.available = 1)
     ORDER BY c.sort, c.name`, store.id);
  const loose = availableItems(store.id, "AND category_id IS NULL");
  if (categories.length === 0 && loose.length === 0) return null;
  if (categories.length === 0 || loose.length > 0) return itemsView(store, t, tr, loose, "loose", 0);
  const size = tr.limited ? 8 : categories.length;
  const pages = Math.max(1, Math.ceil(categories.length / size));
  const slice = categories.slice(page * size, page * size + size);
  const rows = slice.map((cat) => [opt(`cat:${cat.id}`, cat.name)]);
  const nav = pageNav("cats", page, pages, t);
  if (nav.length > 0) rows.push(nav);
  return { text: t.chooseCategory, rows };
}

export function itemsView(
  store: StoreRow, t: Texts, tr: Transport, items: ItemRow[], source: string, page: number,
): OutMessage {
  const size = tr.limited ? LIMITED_PAGE : Math.max(items.length, 1);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const rows = items.slice(page * size, page * size + size).map((item) => {
    const stock = item.stock === 0 ? " · 0" : "";
    return [opt(`item:${item.id}`, item.name, `${formatMoney(item.price_cents, store.locale)}${stock}`)];
  });
  const nav = pageNav(`page:${source}`, page, pages, t);
  if (nav.length > 0) rows.push(nav);
  rows.push([opt("menu:cart", t.cart), opt("menu:home", t.backMenu)]);
  return { text: t.chooseItem, rows };
}

export function cartView(store: StoreRow, state: BotState, t: Texts, tr: Transport): OutMessage {
  const lines = cartLines(store, state);
  const rows: Option[][] = tr.limited
    ? lines.slice(0, LIMITED_PAGE).map((l) => [opt(`line:${l.itemId}`, `${t.adjust}: ${l.name}`)])
    : Object.keys(state.cart).map((id) => [opt(`dec:${id}`, "−"), opt(`inc:${id}`, "+")]);
  rows.push([opt("menu:checkout", t.checkout)],
    [opt("menu:catalog", t.keepShopping), opt("menu:clear", t.clearCart)]);
  return { text: cartText(store, state, t), rows };
}

/** Controles de uma linha do carrinho (canais com limite de opções). */
export function lineView(store: StoreRow, state: BotState, itemId: number, t: Texts): OutMessage {
  const line = cartLines(store, state).find((l) => l.itemId === itemId);
  if (!line) return { text: t.cartEmpty, rows: menuRows(t) };
  return {
    text: `${line.qty}× ${line.name} — ${formatMoney(line.priceCents * line.qty, store.locale)}`,
    rows: [[opt(`dec:${itemId}`, "−1"), opt(`inc:${itemId}`, "+1"), opt("menu:cart", t.cart)]],
  };
}
