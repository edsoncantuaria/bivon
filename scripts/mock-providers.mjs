// Local doubles for Telegram, WhatsApp (Graph API), OpenRouter, Stripe and Mercado Pago.
// Used only by tests and screenshots; production talks to the real APIs by env.
import { createServer } from "node:http";

export function startMockProviders(port) {
  const captured = [];
  let mpPayment = { status: "approved", external_reference: "", transaction_amount: 0 };
  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      let body = {};
      try { body = JSON.parse(raw); } catch { body = { raw }; }
      const url = req.url ?? "";
      const send = (status, data) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(data));
      };
      if (url === "/__captured") return send(200, { captured });
      if (url === "/__reset") { captured.length = 0; return send(200, { ok: true }); }
      if (url === "/__mp-payment") { mpPayment = { ...mpPayment, ...body }; return send(200, { ok: true }); }
      captured.push({ method: req.method, url, body });
      const graph = url.match(/^\/v[\d.]+\/(\d+)(\/messages)?(\?.*)?$/);
      if (graph) {
        if (graph[1].endsWith("000")) return send(400, { error: { message: "Invalid phone number id" } });
        if (graph[2]) return send(200, { messaging_product: "whatsapp", messages: [{ id: `wamid.out.${captured.length}` }] });
        return send(200, { id: graph[1], display_phone_number: "+55 21 99999-0001", verified_name: "Loja Exemplo" });
      }
      const telegram = url.match(/^\/bot[^/]+\/(\w+)$/);
      if (telegram) {
        const method = telegram[1];
        if (method === "getMe") {
          return send(200, { ok: true, result: { id: 123456789, is_bot: true, first_name: "Loja", username: "loja_exemplo_bot" } });
        }
        return send(200, { ok: true, result: true });
      }
      if (url === "/openrouter/chat/completions") {
        const system = body.messages?.[0]?.content ?? "";
        const hasCatalog = system.includes("Catálogo");
        return send(200, {
          choices: [{ message: { content: hasCatalog
            ? "Resposta da base da loja: o item está no catálogo com o preço cadastrado."
            : "Essa informação não está confirmada na loja." } }],
        });
      }
      if (url === "/stripe/v1/checkout/sessions") {
        return send(200, { id: "cs_test_bivon", url: `http://127.0.0.1:${port}/checkout/stripe` });
      }
      if (url === "/mp/checkout/preferences") {
        return send(200, { id: "pref_bivon", init_point: `http://127.0.0.1:${port}/checkout/mp` });
      }
      if (url.startsWith("/mp/v1/payments/")) return send(200, mpPayment);
      if (url.startsWith("/checkout/")) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end("<title>Checkout</title><p>checkout</p>");
      }
      return send(404, { error: "not-found" });
    });
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}
