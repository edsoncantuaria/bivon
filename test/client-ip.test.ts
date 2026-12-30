import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { clientIp, rateLimited } from "../server/http";

const app = new Hono()
  .get("/ip", (c) => c.text(clientIp(c)))
  .get("/limit", (c) => c.text(String(rateLimited(c, "teste-ip", 1))));
const ask = async (path: string, headers: Record<string, string> = {}) =>
  (await app.request(path, { headers })).text();

describe("IP do cliente no rate-limit", () => {
  it("prefere cf-connecting-ip", async () => {
    expect(await ask("/ip", { "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1" })).toBe("203.0.113.7");
  });
  it("usa a entrada mais à direita de x-forwarded-for", async () => {
    expect(await ask("/ip", { "x-forwarded-for": "1.1.1.1, 198.51.100.2" })).toBe("198.51.100.2");
  });
  it("cai em local sem cabeçalho", async () => {
    expect(await ask("/ip")).toBe("local");
  });
  it("trocar a entrada forjada da esquerda não zera o limite", async () => {
    expect(await ask("/limit", { "x-forwarded-for": "1.1.1.1, 198.51.100.3" })).toBe("false");
    expect(await ask("/limit", { "x-forwarded-for": "2.2.2.2, 198.51.100.3" })).toBe("true");
  });
});
