<script lang="ts">
  import { api, ApiError, type Order, type Report, type Store } from "../lib/api";
  import { errorText, t, type Key, type Locale } from "../lib/i18n";
  import { formatMoney, ORDER_STATUSES } from "../../shared/core";
  import Picker from "./Picker.svelte";
  import OrderTicket from "./OrderTicket.svelte";
  import StatusBadge from "./StatusBadge.svelte";
  import ChannelMark from "./ChannelMark.svelte";
  import Modal from "./Modal.svelte";
  import Icon from "./Icon.svelte";

  let { locale, store, providers, toast }: {
    locale: Locale; store: Store;
    providers: { stripe: boolean; mercadopago: boolean };
    toast: (msg: string) => void;
  } = $props();

  let orders = $state<Order[]>([]);
  let filter = $state("");
  let channelFilter = $state("");
  let selectedId = $state<number | null>(null);
  let error = $state("");
  let loading = $state(true);
  const selected = $derived(orders.find((o) => o.id === selectedId) ?? null);
  let report = $state<Report | null>(null);
  let reportOpen = $state(false);
  async function openReport() {
    reportOpen = true;
    try { report = await api<Report>(`/api/stores/${store.id}/report`); } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }

  let request: AbortController | undefined;
  let loadFailed = $state(false);

  async function load() {
    request?.abort();
    const { signal } = (request = new AbortController());
    loading = true;
    error = "";
    loadFailed = false;
    try {
      const parts = [filter && `status=${filter}`, channelFilter && `channel=${channelFilter}`].filter(Boolean);
      const query = parts.length > 0 ? `?${parts.join("&")}` : "";
      const data = await api<{ orders: Order[] }>(`/api/stores/${store.id}/orders${query}`, { signal });
      orders = data.orders;
      if (selectedId === null && orders.length > 0) selectedId = (orders[0] as Order).id;
    } catch (e) {
      if (signal.aborted) return;
      loadFailed = true;
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    } finally {
      if (!signal.aborted) loading = false;
    }
  }
  $effect(() => { void store.id; void filter; void channelFilter; void load(); return () => request?.abort(); });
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
      <Picker label={t(locale, "channelFilter")} bind:value={channelFilter} options={[
        { value: "", label: t(locale, "allChannels") },
        { value: "whatsapp", label: "WhatsApp" },
        { value: "telegram", label: "Telegram" },
      ]} />
      <button type="button" class="btn ghost" onclick={openReport}><Icon name="chart" size={16} />{t(locale, "reportOpen")}</button>
      <a class="btn ghost" href={`/api/stores/${store.id}/orders.csv`}><Icon name="download" size={16} />{t(locale, "exportCsv")}</a>
    </div>
  </header>
  {#if error}
    <div class="form-error load-error" role="alert"><span>{error}</span>
      {#if loadFailed}<button type="button" class="btn ghost" onclick={load}>{t(locale, "retry")}</button>{/if}
    </div>
  {/if}
  {#if loading}<p class="muted">{t(locale, "loading")}</p>
  {:else if orders.length === 0 && !loadFailed}<p class="empty-note">{t(locale, "ordersEmpty")}</p>{/if}

  <div class="orders-layout">
    <div class="card table-card">
      <table class="dense-table">
        <thead><tr>
          <th>{t(locale, "order")}</th><th>{t(locale, "channelFilter")}</th><th>{t(locale, "customer")}</th><th>{t(locale, "status")}</th>
          <th>{t(locale, "fulfillment")}</th><th class="num">{t(locale, "total")}</th>
          <th class="num">{t(locale, "paid")}</th><th>{t(locale, "created")}</th>
        </tr></thead>
        <tbody>
          {#each orders as order (order.id)}
            <tr class:selected={order.id === selectedId} onclick={() => (selectedId = order.id)}>
              <td><strong>#{order.id}</strong></td>
              <td><ChannelMark channel={order.channel} /></td>
              <td>{order.customerName || "—"}</td>
              <td><StatusBadge {locale} status={order.status} /></td>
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

{#if reportOpen}
  <Modal title={t(locale, "reportTitle")} onclose={() => (reportOpen = false)}>
    {#if !report}<p class="muted">{t(locale, "loading")}</p>
    {:else if ORDER_STATUSES.every((s) => (report?.byStatus[s] ?? 0) === 0)}
      <p class="empty-note">{t(locale, "reportEmpty")}</p>
    {:else}
      <div class="report-grid">
        {#each ORDER_STATUSES as s (s)}
          <div class="report-cell"><span>{t(locale, `status_${s}` as Key)}</span><strong>{report.byStatus[s] ?? 0}</strong></div>
        {/each}
        <div class="report-cell"><span>{t(locale, "reportDelivered")}</span><strong>{formatMoney(report.deliveredCents, locale)}</strong></div>
        <div class="report-cell"><span>{t(locale, "reportInProgress")}</span><strong>{formatMoney(report.openCents, locale)}</strong></div>
        <div class="report-cell"><span>{t(locale, "reportPaid")}</span><strong>{formatMoney(report.paidCents, locale)}</strong></div>
      </div>
      <h3>{t(locale, "reportChannels")}</h3>
      <table class="dense-table channel-report">
        <thead><tr>
          <th>{t(locale, "channelFilter")}</th><th class="num">{t(locale, "reportConversations")}</th>
          <th class="num">{t(locale, "reportOrders")}</th><th class="num">{t(locale, "reportRevenue")}</th>
          <th class="num">{t(locale, "reportConversion")}</th>
        </tr></thead>
        <tbody>
          {#each report.byChannel as row (row.channel)}
            <tr>
              <td><ChannelMark channel={row.channel} /></td>
              <td class="num mono">{row.conversations}</td><td class="num mono">{row.orders}</td>
              <td class="num money">{formatMoney(row.deliveredCents, locale)}</td>
              <td class="num mono">{row.conversionPct}%</td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if report.topItems.length > 0}
        <h3>{t(locale, "reportTop")}</h3>
        <ul class="report-top">
          {#each report.topItems as top (top.name)}<li><span>{top.name}</span><span class="mono">{top.qty}×</span></li>{/each}
        </ul>
      {/if}
    {/if}
  </Modal>
{/if}
