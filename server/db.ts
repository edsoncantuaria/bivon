import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

const dbPath = process.env.BIVON_DB ?? "data/bivon.db";
if (dbPath !== ":memory:") mkdirSync(dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);
/** Conversa única por loja + canal + id externo (chat do Telegram ou telefone do WhatsApp). */
const CONVERSATIONS_SQL = (name: string): string => `CREATE TABLE IF NOT EXISTS ${name} (
  id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
  channel TEXT NOT NULL DEFAULT 'telegram',
  chat_id TEXT NOT NULL, customer_name TEXT NOT NULL DEFAULT '', username TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'bot', state_json TEXT NOT NULL DEFAULT '{}',
  unread INTEGER NOT NULL DEFAULT 0, last_at TEXT NOT NULL, last_inbound_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE(store_id, channel, chat_id))`;
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL, plan TEXT NOT NULL DEFAULT 'free', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reset_tokens (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS stores (
  id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', hours TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL DEFAULT 'pt-BR',
  delivery_fee_cents INTEGER NOT NULL DEFAULT 0, min_order_cents INTEGER NOT NULL DEFAULT 0,
  logo_mime TEXT, logo BLOB,
  bot_token_enc TEXT, bot_username TEXT NOT NULL DEFAULT '', webhook_secret TEXT NOT NULL DEFAULT '',
  webhook_status TEXT NOT NULL DEFAULT 'not-configured',
  paused INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
  category_id INTEGER REFERENCES categories(id),
  name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL, stock INTEGER NOT NULL DEFAULT -1,
  available INTEGER NOT NULL DEFAULT 1, photo_mime TEXT, photo BLOB, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS faqs (
  id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
  question TEXT NOT NULL, answer TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS channels (
  id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
  type TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'disconnected',
  public_id TEXT NOT NULL DEFAULT '', external_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, UNIQUE(store_id, type));
CREATE TABLE IF NOT EXISTS webhook_events (
  store_id INTEGER NOT NULL, channel TEXT NOT NULL, event_id TEXT NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY (store_id, channel, event_id));
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES conversations(id),
  direction TEXT NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
  conversation_id INTEGER REFERENCES conversations(id), chat_id TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'recebido',
  fulfillment TEXT NOT NULL DEFAULT 'pickup', address TEXT NOT NULL DEFAULT '',
  subtotal_cents INTEGER NOT NULL, fee_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL, paid_cents INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '', channel TEXT NOT NULL DEFAULT 'telegram',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
  item_id INTEGER, name TEXT NOT NULL, price_cents INTEGER NOT NULL, qty INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), plan TEXT NOT NULL,
  status TEXT NOT NULL, provider TEXT NOT NULL, installments INTEGER NOT NULL DEFAULT 1,
  total_cents INTEGER NOT NULL, paid_cents INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, kind TEXT NOT NULL,
  subscription_id INTEGER, order_id INTEGER,
  amount_cents INTEGER NOT NULL, status TEXT NOT NULL,
  provider TEXT NOT NULL, provider_ref TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL,
  paid_at TEXT);
CREATE INDEX IF NOT EXISTS idx_items_store ON items(store_id, category_id);
CREATE INDEX IF NOT EXISTS idx_orders_store ON orders(store_id, id);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, id);
`);
db.exec(CONVERSATIONS_SQL("conversations"));

// Bancos criados antes da pausa de loja ganham a coluna sem perder dados.
const storeColumns = db.prepare("PRAGMA table_info(stores)").all() as { name: string }[];
if (!storeColumns.some((c) => c.name === "paused")) {
  db.exec("ALTER TABLE stores ADD COLUMN paused INTEGER NOT NULL DEFAULT 0");
}

const columnsOf = (table: string): string[] =>
  (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

// Bancos de antes do multicanal: a conversa ganha canal na chave única (reconstrução da tabela).
if (!columnsOf("conversations").includes("channel")) {
  db.exec("PRAGMA foreign_keys = OFF; BEGIN;");
  db.exec(CONVERSATIONS_SQL("conversations_new"));
  db.exec(`INSERT INTO conversations_new
    (id, store_id, channel, chat_id, customer_name, username, mode, state_json, unread, last_at, last_inbound_at, created_at)
    SELECT id, store_id, 'telegram', chat_id, customer_name, username, mode, state_json, unread, last_at, last_at, created_at
    FROM conversations`);
  db.exec("DROP TABLE conversations; ALTER TABLE conversations_new RENAME TO conversations; COMMIT; PRAGMA foreign_keys = ON;");
}
if (!columnsOf("orders").includes("channel")) {
  db.exec("ALTER TABLE orders ADD COLUMN channel TEXT NOT NULL DEFAULT 'telegram'");
}
db.exec(`CREATE INDEX IF NOT EXISTS idx_conv_channel ON conversations(store_id, channel, last_at);
CREATE INDEX IF NOT EXISTS idx_orders_channel ON orders(store_id, channel);
CREATE UNIQUE INDEX IF NOT EXISTS idx_channels_external ON channels(type, external_id) WHERE external_id <> '';
INSERT OR IGNORE INTO channels (store_id, type, status, public_id, created_at)
  SELECT id, 'telegram', 'connected', bot_username, created_at FROM stores WHERE bot_token_enc IS NOT NULL;`);

export interface UserRow { id: number; name: string; email: string; pass_hash: string; plan: string; created_at: string }
export interface StoreRow {
  id: number; owner_id: number; name: string; description: string; hours: string; locale: string;
  delivery_fee_cents: number; min_order_cents: number; logo_mime: string | null; logo: Uint8Array | null;
  bot_token_enc: string | null; bot_username: string; webhook_secret: string; webhook_status: string;
  paused: number; created_at: string;
}
export interface CategoryRow { id: number; store_id: number; name: string; sort: number; created_at: string }
export interface ItemRow {
  id: number; store_id: number; category_id: number | null; name: string; description: string;
  price_cents: number; stock: number; available: number; photo_mime: string | null;
  photo: Uint8Array | null; created_at: string;
}
export interface FaqRow { id: number; store_id: number; question: string; answer: string; created_at: string }
export type ChannelType = "whatsapp" | "telegram";
export const CHANNEL_TYPES: readonly ChannelType[] = ["whatsapp", "telegram"];
export interface ChannelRow {
  id: number; store_id: number; type: ChannelType; status: string;
  public_id: string; external_id: string; created_at: string;
}
export interface ConversationRow {
  id: number; store_id: number; channel: ChannelType; last_inbound_at: string; chat_id: string; customer_name: string; username: string;
  mode: string; state_json: string; unread: number; last_at: string; created_at: string;
}
export interface MessageRow { id: number; conversation_id: number; direction: string; sender: string; text: string; created_at: string }
export interface OrderRow {
  id: number; store_id: number; conversation_id: number | null; chat_id: string;
  customer_name: string; status: string; fulfillment: string; address: string;
  subtotal_cents: number; fee_cents: number; total_cents: number; paid_cents: number;
  note: string; channel: ChannelType; created_at: string; updated_at: string;
}
export interface OrderItemRow { id: number; order_id: number; item_id: number | null; name: string; price_cents: number; qty: number }
export interface SubscriptionRow {
  id: number; user_id: number; plan: string; status: string; provider: string;
  installments: number; total_cents: number; paid_cents: number; created_at: string;
}
export interface PaymentRow {
  id: number; user_id: number; kind: string; subscription_id: number | null; order_id: number | null;
  amount_cents: number; status: string; provider: string; provider_ref: string;
  created_at: string; paid_at: string | null;
}

type Param = string | number | null | Uint8Array;
export function one<T>(sql: string, ...params: Param[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}
export function all<T>(sql: string, ...params: Param[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}
export function run(sql: string, ...params: Param[]): number {
  const r = db.prepare(sql).run(...params);
  return Number(r.lastInsertRowid);
}
export const nowIso = (): string => new Date().toISOString();
