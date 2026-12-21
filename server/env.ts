/** Avisos de configuração para produção: só leem o ambiente, nunca o alteram. */
export function productionWarnings(env: NodeJS.ProcessEnv = process.env): string[] {
  const warnings: string[] = [];
  const appUrl = env["APP_URL"] ?? "";
  if (!appUrl) warnings.push("APP_URL vazio: webhooks do Telegram, links de pagamento e e-mail de recuperação ficam desligados.");
  else if (!appUrl.startsWith("https://")) warnings.push("APP_URL não usa https: o cookie de sessão sai sem Secure.");
  if ((env["APP_ENCRYPTION_KEY"] ?? "").length < 32) warnings.push("APP_ENCRYPTION_KEY ausente ou curta (mínimo 32 caracteres): tokens do BotFather não são guardados.");
  const telegram = env["TELEGRAM_API_BASE"] ?? "https://api.telegram.org";
  if (telegram !== "https://api.telegram.org") warnings.push("TELEGRAM_API_BASE aponta para fora do Telegram: use só em teste.");
  for (const [name, real] of [
    ["OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1"],
    ["STRIPE_API_BASE", "https://api.stripe.com"],
    ["MERCADO_PAGO_API_BASE", "https://api.mercadopago.com"],
  ] as const) {
    const value = env[name];
    if (value && value !== real) warnings.push(`${name} aponta para um dublê: use só em teste.`);
  }
  const wa = ["WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"];
  const missing = wa.filter((name) => !env[name]);
  if (missing.length > 0 && missing.length < wa.length) {
    warnings.push(`WhatsApp pela metade: faltam ${missing.join(", ")}. Sem as três, o canal não conecta nem recebe.`);
  }
  if (env["WHATSAPP_APP_SECRET"] && !appUrl.startsWith("https://")) {
    warnings.push("WhatsApp exige webhook em https: ajuste APP_URL antes de cadastrar a URL na Meta.");
  }
  const graph = env["WHATSAPP_API_BASE"];
  if (graph && graph !== "https://graph.facebook.com") warnings.push("WHATSAPP_API_BASE aponta para um dublê: use só em teste.");
  if (!env["SMTP_HOST"]) warnings.push("SMTP_HOST vazio: recuperação de senha por e-mail indisponível.");
  return warnings;
}
