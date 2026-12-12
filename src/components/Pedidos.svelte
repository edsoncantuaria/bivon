<script lang="ts">
  import { api, ApiError, type Order, type Store } from "../lib/api";
  import { errorText, t, type Key, type Locale } from "../lib/i18n";
  import { formatMoney, ORDER_STATUSES } from "../../shared/core";
  import Picker from "./Picker.svelte";
  import OrderTicket from "./OrderTicket.svelte";

  let { locale, store, providers, toast }: {
    locale: Locale; store: Store;
    providers: { stripe: boolean; mercadopago: boolean };
    toast: (msg: string) => void;
  } = $props();

  let orders = $state<Order[]>([]);
  let filter = $state("");
  let selectedId = $state<number | null>(null);
  let error = $state("");
  let loading = $state(true);
  const selected = $derived(orders.find((o) => o.id === selectedId) ?? null);
  const ICONS: Record<string, string> = {
    recebido: "●", preparando: "◐", saiu: "➤", entregue: "✓", cancelado: "✕",
  };

  async function load() {
    loading = true;
    try {
      const query = filter ? `?status=${filter}` : "";
      const data = await api<{ orders: Order[] }>(`/api/stores/${store.id}/orders${query}`);
      orders = data.orders;
      if (selectedId === null && orders.length > 0) selectedId = (orders[0] as Order).id;
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    } finally {
      loading = false;
    }
  }
  $effect(() => { void store.id; void filter; void load(); });
  function onChanged(order: Order) {
    orders = orders.map((o) => (o.id === order.id ? order : o));
  }
</script>

<section class="panel-section">
  <header class="section-head">
    <h2>{t(locale, "orders")}</h2>
    <div class="head-actions">
      <Picker label={t(locale, "status")} bind:value={filter} options={[
        { value: "", label: t(locale, "allStatuses") },
        ...ORDER_STATUSES.map((s) => ({ value: s, label: t(locale, `status_${s}` as Key) })),
      ]} />
      <a class="btn ghost" href={`/api/stores/${store.id}/orders.csv`}>{t(locale, "exportCsv")}</a>
    </div>
  </header>
  {#if error}<p class="form-error" role="alert">{error}</p>{/if}
  {#if loading}<p class="muted">{t(locale, "loading")}</p>
  {:else if orders.length === 0}<p class="empty-note">{t(locale, "ordersEmpty")}</p>{/if}

  <div class="orders-layout">
    <div class="card table-card">
      <table class="dense-table">
        <thead><tr>
          <th>{t(locale, "order")}</th><th>{t(locale, "customer")}</th><th>{t(locale, "status")}</th>
          <th>{t(locale, "fulfillment")}</th><th class="num">{t(locale, "total")}</th>
          <th class="num">{t(locale, "paid")}</th><th>{t(locale, "created")}</th>
        </tr></thead>
        <tbody>
          {#each orders as order (order.id)}
            <tr class:selected={order.id === selectedId} onclick={() => (selectedId = order.id)}>
              <td><strong>#{order.id}</strong></td>
              <td>{order.customerName || "—"}</td>
              <td><span class="status-badge st-{order.status}">
                <span aria-hidden="true">{ICONS[order.status]}</span>
                {t(locale, `status_${order.status}` as Key)}</span></td>
              <td>{order.fulfillment === "delivery" ? t(locale, "delivery") : t(locale, "pickup")}</td>
              <td class="num money">{formatMoney(order.totalCents, locale)}</td>
              <td class="num money">{formatMoney(order.paidCents, locale)}</td>
              <td>{new Date(order.createdAt).toLocaleString(locale)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <div class="ficha-pane standalone">
      {#if selected}
        <OrderTicket {locale} order={selected} {providers} {toast} onchanged={onChanged} />
      {:else}
        <p class="empty-note">{t(locale, "selectConversation")}</p>
      {/if}
    </div>
  </div>
</section>
