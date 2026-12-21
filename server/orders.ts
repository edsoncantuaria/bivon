import { all, run, type OrderItemRow } from "./db.js";

/** Devolve ao estoque os itens de um pedido cancelado (só onde há controle). */
export function restockOrder(orderId: number): void {
  const lines = all<OrderItemRow>("SELECT * FROM order_items WHERE order_id = ?", orderId);
  for (const line of lines) {
    if (line.item_id) run("UPDATE items SET stock = stock + ? WHERE id = ? AND stock >= 0", line.qty, line.item_id);
  }
}
