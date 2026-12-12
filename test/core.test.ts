import { describe, expect, it } from "vitest";
import {
  canTransition, cartSubtotal, clampInstallments, csvEscape, formatMoney,
  isBotTokenShape, orderTotal, parseMoneyToCents, partialAmount, planById,
} from "../shared/core";

describe("core", () => {
  it("plans and store limits", () => {
    expect(planById("free").storeLimit).toBe(1);
    expect(planById("loja").priceCents).toBeGreaterThan(0);
    expect(planById("nope").id).toBe("free");
  });
  it("order status transitions", () => {
    expect(canTransition("recebido", "preparando")).toBe(true);
    expect(canTransition("recebido", "entregue")).toBe(false);
    expect(canTransition("saiu", "entregue")).toBe(true);
    expect(canTransition("entregue", "cancelado")).toBe(false);
  });
  it("cart and order totals", () => {
    const lines = [
      { itemId: 1, name: "A", priceCents: 1500, qty: 2 },
      { itemId: 2, name: "B", priceCents: 700, qty: 1 },
    ];
    expect(cartSubtotal(lines)).toBe(3700);
    expect(orderTotal(3700, 500, "delivery")).toBe(4200);
    expect(orderTotal(3700, 500, "pickup")).toBe(3700);
  });
  it("installments 1-12 and partial amounts", () => {
    expect(clampInstallments(0)).toBe(1);
    expect(clampInstallments(12)).toBe(12);
    expect(clampInstallments(99)).toBe(12);
    expect(partialAmount(2000, 5900)).toBe(2000);
    expect(partialAmount(99999, 5900)).toBe(5900);
    expect(partialAmount(0, 5900)).toBe(5900);
  });
  it("money parse and format", () => {
    expect(parseMoneyToCents("12,50")).toBe(1250);
    expect(parseMoneyToCents("1.234,56")).toBe(123456);
    expect(parseMoneyToCents("abc")).toBeNull();
    expect(formatMoney(1250)).toContain("12,50");
  });
  it("csv escape and bot token shape", () => {
    expect(csvEscape('a;"b"')).toBe('"a;""b"""');
    expect(isBotTokenShape("123456789:AAEabcdefghijklmnopqrstuvwxyz012345")).toBe(true);
    expect(isBotTokenShape("not-a-token")).toBe(false);
  });
});
