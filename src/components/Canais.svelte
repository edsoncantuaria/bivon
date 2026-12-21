<script lang="ts">
  import { api, ApiError, json, type ChannelsInfo, type Store } from "../lib/api";
  import { errorText, t, type Key, type Locale } from "../lib/i18n";
  import ChannelMark from "./ChannelMark.svelte";
  import Info from "./Info.svelte";
  import Modal from "./Modal.svelte";
  import Switch from "./Switch.svelte";
  import Copy from "@lucide/svelte/icons/copy";

  let { locale, store, encryptionConfigured, toast, onSaved, onchanged }: {
    locale: Locale; store: Store; encryptionConfigured: boolean;
    toast: (msg: string) => void; onSaved: (store: Store) => void; onchanged: () => void;
  } = $props();

  let info = $state<ChannelsInfo | null>(null);
  let phoneId = $state("");
  let token = $state("");
  let error = $state("");
  let confirmDisconnect = $state<"whatsapp" | "telegram" | null>(null);
  let waPaused = $state(false);
  let tgPaused = $state(false);

  const wa = $derived(info?.channels.find((c) => c.type === "whatsapp"));
  const tg = $derived(info?.channels.find((c) => c.type === "telegram"));
  const waOn = $derived(Boolean(wa && wa.status !== "disconnected"));
  const tgOn = $derived(Boolean(tg && tg.status !== "disconnected"));
  const envReady = $derived(Boolean(info?.whatsappEnv.token && info.whatsappEnv.appSecret && info.whatsappEnv.verifyToken));
  const statusKey = (status: string): Key =>
    status === "paused" ? "channelPaused" : status === "connected" ? "channelConnected" : "channelDisconnected";
  const webhookLabel = $derived(
    store.webhookStatus === "active" ? t(locale, "webhookActive")
    : store.webhookStatus === "webhook-failed" ? t(locale, "webhookFailed")
    : t(locale, "webhookPending"));

  const fail = (e: unknown) => { error = errorText(locale, e instanceof ApiError ? e.code : "generic"); };
  async function load() {
    try {
      info = await api<ChannelsInfo>(`/api/stores/${store.id}/channels`);
      waPaused = wa?.status === "paused";
      tgPaused = tg?.status === "paused";
    } catch (e) { fail(e); }
  }
  async function refreshStore() {
    const me = await api<{ stores: Store[] }>("/api/auth/me");
    const fresh = me.stores.find((s) => s.id === store.id);
    if (fresh) onSaved(fresh);
    await load();
    onchanged();
  }
  $effect(() => { void store.id; token = ""; phoneId = ""; error = ""; void load(); });

  async function connectWhatsApp(event: Event) {
    event.preventDefault();
    error = "";
    try {
      await api(`/api/stores/${store.id}/channels/whatsapp`, json({ phoneNumberId: phoneId.trim() }));
      phoneId = "";
      toast(t(locale, "toastChannelConnected"));
      await refreshStore();
    } catch (e) { fail(e); }
  }
  async function connectBot(event: Event) {
    event.preventDefault();
    error = "";
    try {
      await api(`/api/stores/${store.id}/bot`, json({ token }));
      token = "";
      toast(t(locale, "toastBotConnected"));
      await refreshStore();
    } catch (e) { fail(e); }
  }
  async function refreshWebhook() {
    error = "";
    try {
      await api(`/api/stores/${store.id}/bot/webhook`, json({}));
      toast(t(locale, "webhookActive"));
      await refreshStore();
    } catch (e) { fail(e); }
  }
  async function disconnect() {
    const type = confirmDisconnect;
    confirmDisconnect = null;
    if (!type) return;
    error = "";
    try {
      await api(type === "whatsapp" ? `/api/stores/${store.id}/channels/whatsapp` : `/api/stores/${store.id}/bot`,
        { method: "DELETE" });
      toast(t(locale, "toastDeleted"));
      await refreshStore();
    } catch (e) { fail(e); }
  }
  async function setPaused(type: "whatsapp" | "telegram", paused: boolean) {
    error = "";
    try {
      await api(`/api/stores/${store.id}/channels/${type}/pause`, json({ paused }));
      toast(t(locale, paused ? "toastPaused" : "toastResumed"));
      await refreshStore();
    } catch (e) {
      if (type === "whatsapp") waPaused = !paused; else tgPaused = !paused;
      fail(e);
    }
  }
  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(info?.webhookUrl ?? "");
      toast(t(locale, "toastCopied"));
    } catch { /* área de transferência bloqueada: a URL segue visível para seleção manual */ }
  }
</script>

<div class="card stack-form channels-card">
  <h3>{t(locale, "channelsTitle")}</h3>
  <p class="muted">{t(locale, "channelsHint")}</p>
  {#if error}<p class="form-error" role="alert">{error}</p>{/if}

  <section class="channel-block" aria-label="WhatsApp">
    <header class="channel-head">
      <h4><ChannelMark channel="whatsapp" /> <span>{t(locale, "waTitle")}</span></h4>
      <span class="status-badge" class:st-entregue={wa?.status === "connected"}>{t(locale, statusKey(wa?.status ?? ""))}</span>
    </header>
    {#if info && !envReady}<p class="form-error" role="alert">{t(locale, "waEnvMissing")}</p>{/if}
    {#if waOn}
      <p><strong>{wa?.publicId || t(locale, "waConnected")}</strong></p>
      <Switch bind:checked={waPaused} label={t(locale, waPaused ? "channelResume" : "channelPause")}
        onchange={(next) => setPaused("whatsapp", next)} />
      <button type="button" class="btn ghost danger-text" onclick={() => (confirmDisconnect = "whatsapp")}>
        {t(locale, "waDisconnect")}</button>
    {:else}
      <p class="muted">{t(locale, "waNotConnected")}</p>
      <form class="stack-form" onsubmit={connectWhatsApp}>
        <label class="field"><span>{t(locale, "waPhoneId")}</span>
          <input bind:value={phoneId} inputmode="numeric" autocomplete="off" placeholder="1000000000000" /></label>
        <p class="muted small">{t(locale, "waPhoneHint")}</p>
        <button type="submit" class="btn primary" disabled={!envReady || (!phoneId.trim() && !info?.whatsappDefaultPhoneNumberId)}>
          {t(locale, "waConnect")}</button>
      </form>
    {/if}
    <div class="field">
      <span>{t(locale, "waWebhookUrl")} <Info text={t(locale, "waVerifyNote")} label={t(locale, "waWebhookUrl")} /></span>
      {#if info?.webhookUrl}
        <div class="copy-row">
          <output class="mono url-out">{info.webhookUrl}</output>
          <button type="button" class="btn ghost" onclick={copyUrl}><Copy size={16} aria-hidden="true" />{t(locale, "copyUrl")}</button>
        </div>
      {:else}<p class="muted small">{t(locale, "waWebhookNeedsUrl")}</p>{/if}
    </div>
    <p class="muted small">{t(locale, "waWindowNote")}</p>
  </section>

  <section class="channel-block" aria-label="Telegram">
    <header class="channel-head">
      <h4><ChannelMark channel="telegram" /> <span>{t(locale, "botTitle")}</span>
        <Info text={t(locale, "botHint")} label={t(locale, "botTitle")} /></h4>
      <span class="status-badge" class:st-entregue={tg?.status === "connected"}>{t(locale, statusKey(tg?.status ?? ""))}</span>
    </header>
    {#if !encryptionConfigured}<p class="form-error" role="alert">{t(locale, "encryptionMissing")}</p>{/if}
    {#if tgOn}
      <p><span class="status-badge st-entregue">✓ {t(locale, "botConnected")}</span>
        {#if store.botUsername}<strong> @{store.botUsername}</strong>{/if}</p>
      <p class="muted">{webhookLabel}</p>
      <Switch bind:checked={tgPaused} label={t(locale, tgPaused ? "channelResume" : "channelPause")}
        onchange={(next) => setPaused("telegram", next)} />
      <div class="row-actions">
        <button type="button" class="btn ghost" onclick={refreshWebhook}>{t(locale, "refreshWebhook")}</button>
        <button type="button" class="btn ghost danger-text" onclick={() => (confirmDisconnect = "telegram")}>
          {t(locale, "disconnectBot")}</button>
      </div>
    {:else}
      <p class="muted">{t(locale, "botNotConnected")}.</p>
    {/if}
    <form class="stack-form" onsubmit={connectBot}>
      <label class="field"><span>{t(locale, "botToken")}</span>
        <input bind:value={token} autocomplete="off" placeholder="123456789:AA…" /></label>
      <button type="submit" class="btn primary" disabled={!token.trim()}>{t(locale, "connectBot")}</button>
    </form>
  </section>
</div>

{#if confirmDisconnect}
  <Modal danger title={t(locale, confirmDisconnect === "whatsapp" ? "waDisconnect" : "disconnectBot")}
    onclose={() => (confirmDisconnect = null)}>
    <p>{t(locale, confirmDisconnect === "whatsapp" ? "waDisconnectText" : "disconnectText")}</p>
    <div class="modal-actions">
      <button type="button" class="btn ghost" onclick={() => (confirmDisconnect = null)}>{t(locale, "cancel")}</button>
      <button type="button" class="btn danger" onclick={disconnect}>
        {t(locale, confirmDisconnect === "whatsapp" ? "waDisconnect" : "disconnectBot")}</button>
    </div>
  </Modal>
{/if}
