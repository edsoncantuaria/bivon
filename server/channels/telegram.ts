import { Bot, InlineKeyboard, type Context } from "grammy";
import type { ChannelRow, StoreRow } from "../db.js";
import { handleInbound, COMMANDS } from "../engine/engine.js";
import type { OutMessage, Transport } from "../engine/types.js";
import { decryptSecret, telegramApiBase } from "../providers.js";

export function storeBotToken(store: StoreRow): string | null {
  if (!store.bot_token_enc) return null;
  try {
    return decryptSecret(store.bot_token_enc);
  } catch {
    return null;
  }
}

/** Botões inline do Telegram: cada linha do motor vira uma linha do teclado. */
export function inlineKeyboard(message: OutMessage): InlineKeyboard | undefined {
  if (!message.rows || message.rows.length === 0) return undefined;
  const kb = new InlineKeyboard();
  message.rows.forEach((row, i) => {
    if (i > 0) kb.row();
    for (const o of row) kb.text(o.detail ? `${o.label} · ${o.detail}` : o.label, o.id);
  });
  return kb;
}

const transportFor = (ctx: Context): Transport => ({
  channel: "telegram",
  limited: false,
  async send(message) {
    const kb = inlineKeyboard(message);
    await ctx.reply(message.text, kb ? { reply_markup: kb } : undefined);
  },
});
const identityOf = (ctx: Context) => ({
  chatId: String(ctx.chat?.id ?? ""), name: ctx.from?.first_name ?? "", username: ctx.from?.username ?? "",
});

export async function handleTelegramUpdate(
  store: StoreRow, channel: ChannelRow | undefined, token: string, update: unknown,
): Promise<void> {
  const bot = new Bot(token, { client: { apiRoot: telegramApiBase() } });
  const dispatch = (ctx: Context, kind: "text" | "action" | "command", value: string) =>
    handleInbound(store, channel, transportFor(ctx), identityOf(ctx), { kind, value });

  bot.on("callback_query:data", async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => undefined);
    await dispatch(ctx, "action", ctx.callbackQuery.data);
  });
  bot.on("message:text", async (ctx) => {
    const text = ctx.message.text.trim();
    if (!text.startsWith("/")) { await dispatch(ctx, "text", text); return; }
    const command = text.slice(1).split(/[\s@]/)[0]?.toLowerCase() ?? "";
    if (command in COMMANDS) await dispatch(ctx, "command", command);
  });
  await bot.init();
  await bot.handleUpdate(update as Parameters<Bot["handleUpdate"]>[0]);
}
