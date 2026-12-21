<script lang="ts">
  import { api, ApiError, json, type Order } from "../lib/api";
  import { errorText, t, type Key, type Locale } from "../lib/i18n";
  import { formatMoney, parseMoneyToCents } from "../../shared/core";
  import Picker from "./Picker.svelte";
  import Modal from "./Modal.svelte";
  import StageFocus from "./StageFocus.svelte";
  import Printer from "@lucide/svelte/icons/printer";
  import CreditCard from "@lucide/svelte/icons/credit-card";

  let { locale, order, providers, onchanged, toast }: {
    locale: Locale; order: Order;
    providers: { stripe: boolean; mercadopago: boolean };
    onchanged: (order: Order) => void; toast: (msg: string) => void;
  } = $props();

  let note = $derived(order.note);
  let payOpen = $state(false);
  let confirmCancel = $state(false);
  let provider = $state("mercadopago");
  let installments = $state("1");
  let amount = $state("");
  let error = $state("");

  const NEXT: Record<string, string> = { recebido: "preparando", preparando: "saiu", saiu: "entregue" };
  const remaining = $derived(order.totalCents - order.paidCents);

  async function patch(body: Record<string, unknown>) {
    error = "";
    try {
      const data = await api<{ order: Order; notification: string }>(`/api/orders/${order.id}`, {
        method: "PATCH", body: JSON.stringify(body),
      });
      onchanged(data.order);
      toast(t(locale, "toastStatusSaved"));
      if (data.notification === "sent") toast(t(locale, "notifySent"));
      else if (data.notification === "failed") toast(t(locale, "notifyFailed"));
      else if (data.notification === "no-bot") toast(t(locale, "notifyNoBot"));
      else if (data.notification === "window-closed") toast(t(locale, "notifyWindowClosed"));
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  async function pay() {
    error = "";
    const amountCents = amount ? parseMoneyToCents(amount) : remaining;
    if (amountCents === null || amountCents <= 0) { error = t(locale, "err_generic"); return; }
    try {
      const data = await api<{ url: string }>(`/api/orders/${order.id}/checkout`,
        json({ provider, installments: Number(installments), amountCents }));
      payOpen = false;
      window.open(data.url, "_blank", "noopener");
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  function printTicket() {
    document.body.classList.add("printing-ticket");
    window.print();
    document.body.classList.remove("printing-ticket");
  }
</script>

<article class="ticket" aria-label={`${t(locale, "ticket")} #${order.id}`}>
  <header class="ticket-head">
    <div>
      <strong>{t(locale, "order")} #{order.id}</strong>
      <span class="muted"> · {order.customerName || "—"}</span>
    </div>
    <StageFocus {locale} status={order.status} size="sm" plain />
  </header>
  <ul class="ticket-items">
    {#each order.items as line (line.id)}
      <li><span>{line.qty}× {line.name}</span><span class="money">{formatMoney(line.priceCents * line.qty, locale)}</span></li>
    {/each}
  </ul>
  <dl class="ticket-sums">
    <div><dt>{t(locale, "subtotal")}</dt><dd class="money">{formatMoney(order.subtotalCents, locale)}</dd></div>
    {#if order.feeCents > 0}
      <div><dt>{t(locale, "fee")}</dt><dd class="money">{formatMoney(order.feeCents, locale)}</dd></div>
    {/if}
    <div class="ticket-total"><dt>{t(locale, "total")}</dt><dd class="money">{formatMoney(order.totalCents, locale)}</dd></div>
    <div><dt>{t(locale, "paid")}</dt><dd class="money">{formatMoney(order.paidCents, locale)}</dd></div>
    {#if remaining > 0}
      <div><dt>{t(locale, "remaining")}</dt><dd class="money">{formatMoney(remaining, locale)}</dd></div>
    {/if}
  </dl>
  <p class="ticket-where">
    {order.fulfillment === "delivery" ? `${t(locale, "delivery")} · ${order.address}` : t(locale, "pickup")}
  </p>
  {#if error}<p class="form-error" role="alert">{error}</p>{/if}
  <label class="field compact"><span>{t(locale, "orderNote")}</span>
    <input bind:value={note} onchange={() => patch({ note })} /></label>
  <div class="ticket-actions">
    {#if NEXT[order.status]}
      <button type="button" class="btn primary" onclick={() => patch({ status: NEXT[order.status] })}>
        {t(locale, `next_${NEXT[order.status]}` as Key)}
      </button>
    {/if}
    {#if remaining > 0 && (providers.stripe || providers.mercadopago)}
      <button type="button" class="btn ghost" onclick={() => (payOpen = true)}><CreditCard size={16} aria-hidden="true" />{t(locale, "payOrder")}</button>
    {/if}
    <button type="button" class="btn ghost" onclick={printTicket}><Printer size={16} aria-hidden="true" />{t(locale, "printTicket")}</button>
    {#if order.status !== "entregue" && order.status !== "cancelado"}
      <button type="button" class="btn ghost danger-text" onclick={() => (confirmCancel = true)}>
        {t(locale, "cancelOrder")}
      </button>
    {/if}
  </div>
</article>

{#if payOpen}
  <Modal title={t(locale, "payOrder")} onclose={() => (payOpen = false)}>
    <p class="muted">{t(locale, "partialHint")}</p>
    <Picker label={t(locale, "provider")} bind:value={provider} options={[
      ...(providers.mercadopago ? [{ value: "mercadopago", label: "Mercado Pago" }] : []),
      ...(providers.stripe ? [{ value: "stripe", label: "Stripe" }] : []),
    ]} />
    <Picker label={t(locale, "installments")} bind:value={installments}
      options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}x` }))} />
    <label class="field"><span>{t(locale, "amountNow")}</span>
      <input bind:value={amount} inputmode="decimal" placeholder={(remaining / 100).toFixed(2)} /></label>
    {#if error}<p class="form-error" role="alert">{error}</p>{/if}
    <div class="modal-actions">
      <button type="button" class="btn ghost" onclick={() => (payOpen = false)}>{t(locale, "cancel")}</button>
      <button type="button" class="btn primary" onclick={pay}>{t(locale, "payOrder")}</button>
    </div>
  </Modal>
{/if}

{#if confirmCancel}
  <Modal danger title={t(locale, "cancelOrderTitle")} onclose={() => (confirmCancel = false)}>
    <p>{t(locale, "cancelOrderText")}</p>
    <div class="modal-actions">
      <button type="button" class="btn ghost" onclick={() => (confirmCancel = false)}>{t(locale, "keepOrder")}</button>
      <button type="button" class="btn danger"
        onclick={() => { confirmCancel = false; void patch({ status: "cancelado" }); }}>{t(locale, "cancelOrder")}</button>
    </div>
  </Modal>
{/if}
