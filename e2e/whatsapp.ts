import { createHmac } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";

export const WA_SECRET = "e2e-whatsapp-app-secret";
let seq = 1;

/** Mensagem do cliente no formato da Cloud API, assinada como a Meta assina. */
export async function whatsappInbound(
  request: APIRequestContext, phoneNumberId: string, from: string,
  message: Record<string, unknown>, name = "Cliente Zap",
) {
  const raw = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ id: "waba", changes: [{ field: "messages", value: {
      messaging_product: "whatsapp", metadata: { phone_number_id: phoneNumberId },
      contacts: [{ wa_id: from, profile: { name } }],
      messages: [{ from, ...message }] } }] }],
  });
  const signature = `sha256=${createHmac("sha256", WA_SECRET).update(raw).digest("hex")}`;
  return request.post("/api/whatsapp/webhook", {
    headers: { "content-type": "application/json", "x-hub-signature-256": signature }, data: raw,
  });
}
export const waText = (text: string) => ({ id: `wamid.e2e.${seq++}`, type: "text", text: { body: text } });
export const waAction = (id: string) =>
  ({ id: `wamid.e2e.${seq++}`, type: "interactive", interactive: { type: "list_reply", list_reply: { id, title: id } } });
