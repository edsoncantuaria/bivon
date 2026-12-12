<script lang="ts">
  import { api, ApiError, json, type AppConfig, type Billing, type User } from "../lib/api";
  import { errorText, t, type Key, type Locale } from "../lib/i18n";
  import { formatMoney, parseMoneyToCents } from "../../shared/core";
  import Picker from "./Picker.svelte";
  import Modal from "./Modal.svelte";

  let { locale, user, config, toast }: {
    locale: Locale; user: User; config: AppConfig | null; toast: (msg: string) => void;
  } = $props();

  let billing = $state<Billing | null>(null);
  let error = $state("");
  let payPlan = $state<string | null>(null);
  let provider = $state("mercadopago");
  let installments = $state("1");
  let amount = $state("");
  const planText: Record<string, Key> = { free: "planFree", essencial: "planEssencial", loja: "planLoja" };

  async function load() {
    try {
      billing = await api<Billing>("/api/billing");
      if (billing.providers.stripe && !billing.providers.mercadopago) provider = "stripe";
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  $effect(() => { void load(); });

  async function subscribe() {
    if (!payPlan) return;
    error = "";
    const amountCents = amount ? parseMoneyToCents(amount) : undefined;
    if (amount && (amountCents === null || amountCents === undefined || amountCents <= 0)) {
      error = t(locale, "err_generic");
      return;
    }
    try {
      const data = await api<{ url: string }>("/api/billing/checkout",
        json({ plan: payPlan, provider, installments: Number(installments), amountCents }));
      payPlan = null;
      window.open(data.url, "_blank", "noopener");
      toast(t(locale, "history"));
      await load();
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
</script>

<section class="panel-section">
  <header class="section-head"><h2>{t(locale, "billingTitle")}</h2></header>
  <p class="muted">{t(locale, "currentPlan")}: <strong>{billing?.plan ?? user.plan}</strong></p>
  {#if error}<p class="form-error" role="alert">{error}</p>{/if}
  {#if billing && !billing.providers.stripe && !billing.providers.mercadopago}
    <p class="empty-note">{t(locale, "providerMissing")}</p>
  {/if}

  <div class="plans-row app-plans">
    {#each config?.plans ?? [] as plan (plan.id)}
      <article class="plan-card light">
        <h3>{plan.id}</h3>
        <p class="plan-price">
          {plan.priceCents === 0 ? t(locale, "free") : formatMoney(plan.priceCents, locale)}
          {#if plan.priceCents > 0}<small>{t(locale, "perMonth")}</small>{/if}
        </p>
        <p>{t(locale, planText[plan.id] ?? "planFree")}</p>
        <p class="muted">{plan.storeLimit} {t(locale, "storeLimit")}</p>
        {#if plan.priceCents > 0}
          <button type="button" class="btn primary" onclick={() => { payPlan = plan.id; amount = ""; }}>
            {t(locale, "subscribe")}</button>
        {/if}
      </article>
    {/each}
  </div>

  <div class="card table-card">
    <h3>{t(locale, "history")}</h3>
    {#if !billing || billing.payments.length === 0}
      <p class="empty-note">{t(locale, "noPayments")}</p>
    {:else}
      <table class="dense-table">
        <thead><tr>
          <th>{t(locale, "receipt")}</th><th>{t(locale, "kindSubscription")} / {t(locale, "kindOrder")}</th>
          <th class="num">{t(locale, "total")}</th><th>{t(locale, "status")}</th>
          <th>{t(locale, "provider")}</th><th>{t(locale, "created")}</th>
        </tr></thead>
        <tbody>
          {#each billing.payments as payment (payment.id)}
            <tr>
              <td>#{payment.id}</td>
              <td>{payment.kind === "order"
                ? `${t(locale, "kindOrder")} #${payment.orderId ?? ""}`
                : t(locale, "kindSubscription")}</td>
              <td class="num money">{formatMoney(payment.amountCents, locale)}</td>
              <td><span class="status-badge" class:st-entregue={payment.status === "paid"}
                class:st-preparando={payment.status === "pending"}
                class:st-cancelado={payment.status === "failed"}>
                {t(locale, `payStatus_${payment.status}` as Key)}</span></td>
              <td>{payment.provider}</td>
              <td>{new Date(payment.paidAt ?? payment.createdAt).toLocaleString(locale)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
</section>

{#if payPlan}
  <Modal title={`${t(locale, "subscribe")} · ${payPlan}`} onclose={() => (payPlan = null)}>
    <p class="muted">{t(locale, "partialHint")}</p>
    <Picker label={t(locale, "provider")} bind:value={provider} options={[
      ...(billing?.providers.mercadopago ? [{ value: "mercadopago", label: "Mercado Pago" }] : []),
      ...(billing?.providers.stripe ? [{ value: "stripe", label: "Stripe" }] : []),
    ]} />
    <Picker label={t(locale, "installments")} bind:value={installments}
      options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}x` }))} />
    <label class="field"><span>{t(locale, "amountNow")}</span>
      <input bind:value={amount} inputmode="decimal" /></label>
    {#if error}<p class="form-error" role="alert">{error}</p>{/if}
    <div class="modal-actions">
      <button type="button" class="btn ghost" onclick={() => (payPlan = null)}>{t(locale, "cancel")}</button>
      <button type="button" class="btn primary" onclick={subscribe}>{t(locale, "subscribe")}</button>
    </div>
  </Modal>
{/if}
