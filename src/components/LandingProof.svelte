<script lang="ts">
  import Plus from "@lucide/svelte/icons/plus";
  import Minus from "@lucide/svelte/icons/minus";
  import { t, type Locale } from "../lib/i18n";
  import { canTransition, cartSubtotal, formatMoney, orderTotal, type CartLine } from "../../shared/core";
  import StageFocus from "./StageFocus.svelte";

  let { locale }: { locale: Locale } = $props();
  const FEE = 500;
  const MIN = 2000;
  const CATALOG = [
    { itemId: 1, key: "proofItem1", priceCents: 1200 },
    { itemId: 2, key: "proofItem2", priceCents: 900 },
    { itemId: 3, key: "proofItem3", priceCents: 1500 },
  ] as const;
  const FLOW = ["recebido", "preparando", "saiu", "entregue"] as const;

  let qty = $state<Record<number, number>>({ 1: 0, 2: 0, 3: 0 });
  let fulfillment = $state<"delivery" | "pickup">("delivery");
  let placed = $state<{ id: number; status: string } | null>(null);
  let seq = 0;

  const lines = $derived<CartLine[]>(CATALOG.filter((c) => (qty[c.itemId] ?? 0) > 0).map((c) => ({
    itemId: c.itemId, name: t(locale, c.key), priceCents: c.priceCents, qty: qty[c.itemId] ?? 0,
  })));
  const subtotal = $derived(cartSubtotal(lines));
  const total = $derived(orderTotal(subtotal, FEE, fulfillment));
  const missing = $derived(Math.max(0, MIN - subtotal));
  const canConfirm = $derived(lines.length > 0 && missing === 0 && placed === null);
  const nextStatus = $derived(
    placed ? FLOW.find((s) => canTransition(placed?.status ?? "", s)) : undefined);

  const step = (id: number, delta: number) => { qty[id] = Math.max(0, Math.min(9, (qty[id] ?? 0) + delta)); };
  function confirm() { seq += 1; placed = { id: seq, status: "recebido" }; }
  function advance() { if (placed && nextStatus) placed = { ...placed, status: nextStatus }; }
  function reset() { qty = { 1: 0, 2: 0, 3: 0 }; placed = null; }
</script>

<div class="proof-grid">
  <div class="proof-items">
    {#each CATALOG as item (item.itemId)}
      <div class="proof-item">
        <div class="proof-name"><strong>{t(locale, item.key)}</strong>
          <span class="money muted">{formatMoney(item.priceCents, locale)}</span></div>
        <div class="stepper">
          <button type="button" aria-label={`${t(locale, item.key)} −`} disabled={placed !== null || (qty[item.itemId] ?? 0) === 0}
            onclick={() => step(item.itemId, -1)}><Minus size={16} aria-hidden="true" /></button>
          <output class="mono" aria-label={t(locale, item.key)}>{qty[item.itemId]}</output>
          <button type="button" aria-label={`${t(locale, item.key)} +`} disabled={placed !== null}
            onclick={() => step(item.itemId, 1)}><Plus size={16} aria-hidden="true" /></button>
        </div>
      </div>
    {/each}
    <fieldset class="seg" disabled={placed !== null}>
      <legend>{t(locale, "proofFulfill")}</legend>
      <button type="button" aria-pressed={fulfillment === "delivery"} onclick={() => (fulfillment = "delivery")}>
        {t(locale, "delivery")}</button>
      <button type="button" aria-pressed={fulfillment === "pickup"} onclick={() => (fulfillment = "pickup")}>
        {t(locale, "pickup")}</button>
    </fieldset>
    <p class="proof-rule">{t(locale, "proofRule")}</p>
  </div>

  <article class="plate" aria-live="polite">
    <header class="plate-head">
      <strong>{t(locale, "ticket")}{placed ? ` #${String(placed.id).padStart(4, "0")}` : ""}</strong>
      
    </header>
    {#if placed}<StageFocus {locale} status={placed.status} plain />{/if}
    {#if lines.length === 0}
      <p class="plate-empty">{t(locale, "proofEmpty")}</p>
    {:else}
      <ul class="plate-lines">
        {#each lines as line (line.itemId)}
          <li><span>{line.qty}× {line.name}</span><span class="money">{formatMoney(line.priceCents * line.qty, locale)}</span></li>
        {/each}
      </ul>
    {/if}
    <dl class="plate-sums">
      <div><dt>{t(locale, "subtotal")}</dt><dd class="money">{formatMoney(subtotal, locale)}</dd></div>
      {#if fulfillment === "delivery"}
        <div><dt>{t(locale, "fee")}</dt><dd class="money">{formatMoney(FEE, locale)}</dd></div>
      {/if}
      <div class="plate-total"><dt>{t(locale, "total")}</dt><dd class="money">{formatMoney(total, locale)}</dd></div>
    </dl>
    <p class="plate-min" class:ok={missing === 0 && lines.length > 0}>
      {#if lines.length === 0 || missing > 0}
        {t(locale, "proofMin")} {formatMoney(MIN, locale)} · {t(locale, "proofMissing")} {formatMoney(missing, locale)}
      {:else}{t(locale, "proofReady")}{/if}
    </p>
    {#if !placed}
      <button type="button" class="btn primary big" disabled={!canConfirm} onclick={confirm}>{t(locale, "proofConfirm")}</button>
    {:else if nextStatus}
      <button type="button" class="btn primary big" onclick={advance}>{t(locale, "proofAdvance")}</button>
    {:else}
      <button type="button" class="btn ghost big" onclick={reset}>{t(locale, "proofReset")}</button>
    {/if}
    <p class="plate-note">{t(locale, "proofNote")}</p>
  </article>
</div>
