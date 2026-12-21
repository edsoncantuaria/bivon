import { createHmac } from "node:crypto";

/** Integração com o ecossistema: avisa um sistema irmão (ex.: CRM) de
 *  pedido novo, sem acoplar. Desligado sem ECOSYSTEM_WEBHOOK_URL. */
export function ecosystemSignature(secret: string, raw: string): string {
  return `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
}

export async function emitEcosystemEvent(
  event: string, payload: Record<string, unknown>,
  env: NodeJS.ProcessEnv = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  const url = env["ECOSYSTEM_WEBHOOK_URL"] ?? "";
  if (!url) return false;
  const raw = JSON.stringify({ event, source: "bivon", at: new Date().toISOString(), data: payload });
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const secret = env["ECOSYSTEM_WEBHOOK_SECRET"] ?? "";
  if (secret) headers["x-ecosystem-signature-256"] = ecosystemSignature(secret, raw);
  try {
    const res = await fetchFn(url, { method: "POST", headers, body: raw, signal: AbortSignal.timeout(5000) });
    return res.ok;
  } catch { return false; }
}
