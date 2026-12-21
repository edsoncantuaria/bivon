import { randomBytes, scryptSync } from "node:crypto";
import { nowIso, one, run } from "./db.js";
import { saveChannel } from "./channels/registry.js";

/** Demo só existe fora de produção: em produção o seed recusa rodar, mesmo com a flag. */
export function assertSeedAllowed(env: NodeJS.ProcessEnv = process.env): void {
  if (env["NODE_ENV"] === "production") throw new Error("seed-blocked-in-production");
  if (env["BIVON_ALLOW_SEED"] !== "1") throw new Error("seed-needs-BIVON_ALLOW_SEED=1");
}

const DEMO_EMAIL = "demo@bivon.example";

/** Conta, loja, catálogo, FAQ e conversas dos dois canais para demonstração e capturas locais. */
export function seedDemo(env: NodeJS.ProcessEnv = process.env): { email: string; password: string; storeId: number } {
  assertSeedAllowed(env);
  const password = env["SEED_PASSWORD"] ?? "demo-bivon-123";
  const existing = one<{ id: number }>("SELECT id FROM users WHERE email = ?", DEMO_EMAIL);
  if (existing) {
    const store = one<{ id: number }>("SELECT id FROM stores WHERE owner_id = ?", existing.id);
    return { email: DEMO_EMAIL, password, storeId: store?.id ?? 0 };
  }
  const salt = randomBytes(16).toString("hex");
  const userId = run("INSERT INTO users (name, email, pass_hash, created_at) VALUES (?, ?, ?, ?)",
    "Conta demonstração", DEMO_EMAIL, `${salt}:${scryptSync(password, salt, 64).toString("hex")}`, nowIso());
  const storeId = run(`INSERT INTO stores (owner_id, name, description, hours, delivery_fee_cents, min_order_cents, created_at)
    VALUES (?, 'Padaria Exemplo', 'Pães e bolos do bairro', 'seg–sáb 7h–19h', 500, 1500, ?)`, userId, nowIso());
  const catId = run("INSERT INTO categories (store_id, name, created_at) VALUES (?, 'Pães', ?)", storeId, nowIso());
  const items: [string, number][] = [["Pão de fermentação natural", 1800], ["Focaccia de alecrim", 2200], ["Baguete", 1200]];
  for (const [name, price] of items) {
    run("INSERT INTO items (store_id, category_id, name, price_cents, stock, created_at) VALUES (?, ?, ?, ?, 20, ?)",
      storeId, catId, name, price, nowIso());
  }
  run("INSERT INTO faqs (store_id, question, answer, created_at) VALUES (?, ?, ?, ?)",
    storeId, "Vocês entregam no domingo?", "Domingo só retirada, das 7h às 12h.", nowIso());
  saveChannel(storeId, "whatsapp", { status: "connected", publicId: "+55 21 99999-0001", externalId: "100000000009001" });
  saveChannel(storeId, "telegram", { status: "connected", publicId: "padaria_exemplo_bot" });
  return { email: DEMO_EMAIL, password, storeId };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = seedDemo();
  process.stdout.write(`seed ok: ${result.email} (loja ${result.storeId}); senha em SEED_PASSWORD ou no README\n`);
}
