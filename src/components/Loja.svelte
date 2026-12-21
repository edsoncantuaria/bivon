<script lang="ts">
  import { api, ApiError, json, type AppConfig, type Faq, type Store } from "../lib/api";
  import { errorText, t, type Locale } from "../lib/i18n";
  import { parseMoneyToCents } from "../../shared/core";
  import LanguagePicker from "./LanguagePicker.svelte";
  import PhotoField from "./PhotoField.svelte";
  import Modal from "./Modal.svelte";
  import Info from "./Info.svelte";
  import Switch from "./Switch.svelte";
  import Download from "@lucide/svelte/icons/download";
  import Pause from "@lucide/svelte/icons/pause";

  let { locale, store, config, toast, onSaved, onDeleted, onchanged }: {
    locale: Locale; store: Store | null; config: AppConfig | null;
    toast: (msg: string) => void;
    onSaved: (store: Store) => void; onDeleted: () => void; onchanged: () => void;
  } = $props();

  let name = $state("");
  let description = $state("");
  let hours = $state("");
  let botLocale = $state("pt-BR");
  let fee = $state("0,00");
  let minOrder = $state("0,00");
  let logo = $state<File | null>(null);
  let logoRemoved = $state(false);
  let token = $state("");
  let faqs = $state<Faq[]>([]);
  let faqQuestion = $state("");
  let faqAnswer = $state("");
  let editingFaq = $state<Faq | null>(null);
  let error = $state("");
  let confirmDeleteStore = $state(false);
  let confirmDisconnect = $state(false);
  let confirmFaq = $state<Faq | null>(null);
  let paused = $state(false);

  $effect(() => {
    name = store?.name ?? "";
    description = store?.description ?? "";
    hours = store?.hours ?? "";
    botLocale = store?.locale ?? locale;
    fee = ((store?.deliveryFeeCents ?? 0) / 100).toFixed(2).replace(".", ",");
    minOrder = ((store?.minOrderCents ?? 0) / 100).toFixed(2).replace(".", ",");
    logo = null; logoRemoved = false; token = "";
    paused = store?.paused ?? false;
    if (store) void loadFaqs(store.id);
    else faqs = [];
  });
  async function loadFaqs(storeId: number) {
    try {
      const data = await api<{ faqs: Faq[] }>(`/api/stores/${storeId}/catalog`);
      faqs = data.faqs;
    } catch {
      faqs = [];
    }
  }
  async function saveStore(event: Event) {
    event.preventDefault();
    error = "";
    const feeCents = parseMoneyToCents(fee);
    const minCents = parseMoneyToCents(minOrder);
    if (feeCents === null || minCents === null) { error = t(locale, "err_generic"); return; }
    const form = new FormData();
    form.set("name", name);
    form.set("description", description);
    form.set("hours", hours);
    form.set("locale", botLocale);
    form.set("deliveryFeeCents", String(feeCents));
    form.set("minOrderCents", String(minCents));
    if (logo) form.set("logo", logo);
    if (logoRemoved) form.set("removeLogo", "1");
    try {
      const data = store
        ? await api<{ store: Store }>(`/api/stores/${store.id}`, { method: "PUT", body: form })
        : await api<{ store: Store }>("/api/stores", { method: "POST", body: form });
      toast(t(locale, "toastStoreSaved"));
      onSaved(data.store);
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  async function connectBot(event: Event) {
    event.preventDefault();
    if (!store) return;
    error = "";
    try {
      const data = await api<{ store: Store }>(`/api/stores/${store.id}/bot`, json({ token }));
      token = "";
      toast(t(locale, "toastBotConnected"));
      onSaved(data.store);
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  async function refreshWebhook() {
    if (!store) return;
    error = "";
    try {
      await api(`/api/stores/${store.id}/bot/webhook`, json({}));
      const me = await api<{ stores: Store[] }>("/api/auth/me");
      const fresh = me.stores.find((s) => s.id === store.id);
      if (fresh) onSaved(fresh);
      toast(t(locale, "webhookActive"));
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  async function disconnectBot() {
    if (!store) return;
    error = "";
    try {
      await api(`/api/stores/${store.id}/bot`, { method: "DELETE" });
      confirmDisconnect = false;
      const me = await api<{ stores: Store[] }>("/api/auth/me");
      const fresh = me.stores.find((s) => s.id === store.id);
      if (fresh) onSaved(fresh);
      toast(t(locale, "toastDeleted"));
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  async function setPaused(next: boolean) {
    if (!store) return;
    error = "";
    try {
      const data = await api<{ store: Store }>(`/api/stores/${store.id}/pause`, json({ paused: next }));
      onSaved(data.store);
      toast(t(locale, next ? "toastPaused" : "toastResumed"));
      onchanged();
    } catch (e) {
      paused = !next;
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  async function saveFaq(event: Event) {
    event.preventDefault();
    if (!store) return;
    error = "";
    try {
      if (editingFaq) {
        await api(`/api/faqs/${editingFaq.id}`, {
          method: "PUT", body: JSON.stringify({ question: faqQuestion, answer: faqAnswer }),
        });
      } else {
        await api(`/api/stores/${store.id}/faqs`, json({ question: faqQuestion, answer: faqAnswer }));
      }
      faqQuestion = ""; faqAnswer = ""; editingFaq = null;
      toast(t(locale, "toastFaqSaved"));
      await loadFaqs(store.id);
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  async function deleteFaq(faq: Faq) {
    if (!store) return;
    try {
      await api(`/api/faqs/${faq.id}`, { method: "DELETE" });
      toast(t(locale, "toastDeleted"));
      await loadFaqs(store.id);
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  async function deleteStore() {
    if (!store) return;
    try {
      await api(`/api/stores/${store.id}`, { method: "DELETE" });
      confirmDeleteStore = false;
      toast(t(locale, "toastDeleted"));
      onDeleted();
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
      confirmDeleteStore = false;
    }
  }
  const webhookLabel = $derived(
    store?.webhookStatus === "active" ? t(locale, "webhookActive")
    : store?.webhookStatus === "webhook-failed" ? t(locale, "webhookFailed")
    : t(locale, "webhookPending"));
</script>

<section class="panel-section">
  <header class="section-head">
    <h2>{store ? t(locale, "store") : t(locale, "setupTitle")}</h2>
    {#if store}
      <Switch bind:checked={paused} label={t(locale, paused ? "resumeStore" : "pauseStore")} onchange={setPaused} />
    {/if}
  </header>
  {#if store?.paused}<p class="paused-bar"><Pause size={16} aria-hidden="true" />{t(locale, "pausedBanner")}</p>{/if}
  {#if !store}<p class="muted">{t(locale, "setupText")}</p>{/if}
  {#if error}<p class="form-error" role="alert">{error}</p>{/if}

  <div class="catalog-grid">
    <form class="card stack-form" onsubmit={saveStore}>
      <PhotoField {locale} label={t(locale, "logo")}
        existingUrl={store?.hasLogo ? `/api/stores/${store.id}/logo` : null}
        bind:file={logo} bind:removed={logoRemoved} />
      <label class="field"><span>{t(locale, "storeName")}</span>
        <input bind:value={name} required minlength="2" /></label>
      <label class="field"><span>{t(locale, "storeDesc")}</span>
        <textarea bind:value={description} rows="2"></textarea></label>
      <label class="field"><span>{t(locale, "storeHours")}</span>
        <input bind:value={hours} placeholder="seg–sex 8h–18h" /></label>
      <div class="form-row">
        <label class="field grow"><span>{t(locale, "deliveryFee")}</span>
          <input bind:value={fee} inputmode="decimal" /></label>
        <label class="field grow"><span>{t(locale, "minOrder")}</span>
          <input bind:value={minOrder} inputmode="decimal" /></label>
      </div>
      <LanguagePicker align="start" caption={t(locale, "botLanguage")}
        label={t(locale, "botLanguage")} bind:value={botLocale} options={[
        { value: "pt-BR", code: "PT", name: "Português" },
        { value: "en", code: "EN", name: "English" },
        { value: "es", code: "ES", name: "Español" },
      ]} />
      <button type="submit" class="btn primary">
        {store ? t(locale, "saveStore") : t(locale, "createStore")}</button>
      {#if store}
        <button type="button" class="btn ghost danger-text" onclick={() => (confirmDeleteStore = true)}>
          {t(locale, "deleteStore")}</button>
      {/if}
    </form>

    <div class="stack-col">
      {#if store}
        <div class="card stack-form">
          <h3>{t(locale, "botTitle")}
            <Info text={t(locale, "botHint")} label={t(locale, "botTitle")} /></h3>
          {#if config && !config.encryptionConfigured}
            <p class="form-error" role="alert">{t(locale, "encryptionMissing")}</p>
          {/if}
          {#if store.botConfigured}
            <p><span class="status-badge st-entregue">✓ {t(locale, "botConnected")}</span>
              {#if store.botUsername}<strong> @{store.botUsername}</strong>{/if}</p>
            <p class="muted">{webhookLabel}</p>
            <div class="row-actions">
              <button type="button" class="btn ghost" onclick={refreshWebhook}>{t(locale, "refreshWebhook")}</button>
              <button type="button" class="btn ghost danger-text" onclick={() => (confirmDisconnect = true)}>
                {t(locale, "disconnectBot")}</button>
            </div>
          {:else}
            <p class="muted">{t(locale, "botNotConnected")}. {t(locale, "botHint")}</p>
          {/if}
          <form class="stack-form" onsubmit={connectBot}>
            <label class="field"><span>{t(locale, "botToken")}</span>
              <input bind:value={token} autocomplete="off" placeholder="123456789:AA…" /></label>
            <button type="submit" class="btn primary" disabled={!token.trim()}>{t(locale, "connectBot")}</button>
          </form>
        </div>

        <div class="card stack-form">
          <h3>{t(locale, "backupTitle")}</h3>
          <p class="muted">{t(locale, "backupText")}</p>
          <a class="btn ghost" href={`/api/stores/${store.id}/export.json`}>
            <Download size={16} aria-hidden="true" />{t(locale, "backupJson")}</a>
        </div>

        <div class="card stack-form">
          <h3>{t(locale, "faqTitle")}
            <Info text={t(locale, "faqHint")} label={t(locale, "faqTitle")} /></h3>
          <p class="muted">{config?.openRouterConfigured ? t(locale, "aiOn") : t(locale, "aiOff")}</p>
          <ul class="simple-list">
            {#each faqs as faq (faq.id)}
              <li>
                <span><strong>{faq.question}</strong><br /><small class="muted">{faq.answer}</small></span>
                <span class="row-actions">
                  <button type="button" class="link-btn"
                    onclick={() => { editingFaq = faq; faqQuestion = faq.question; faqAnswer = faq.answer; }}>
                    {t(locale, "edit")}</button>
                  <button type="button" class="link-btn danger-text" onclick={() => (confirmFaq = faq)}>
                    {t(locale, "delete")}</button>
                </span>
              </li>
            {/each}
          </ul>
          <form class="stack-form" onsubmit={saveFaq}>
            <label class="field"><span>{t(locale, "faqQuestion")}</span>
              <input bind:value={faqQuestion} required minlength="3" /></label>
            <label class="field"><span>{t(locale, "faqAnswer")}</span>
              <textarea bind:value={faqAnswer} rows="2" required></textarea></label>
            <button type="submit" class="btn primary">
              {editingFaq ? t(locale, "save") : t(locale, "newFaq")}</button>
          </form>
        </div>
      {/if}
    </div>
  </div>
</section>

{#if confirmDeleteStore}
  <Modal danger title={t(locale, "deleteConfirmTitle")} onclose={() => (confirmDeleteStore = false)}>
    <p>{t(locale, "deleteConfirmText")}</p>
    <div class="modal-actions">
      <button type="button" class="btn ghost" onclick={() => (confirmDeleteStore = false)}>{t(locale, "cancel")}</button>
      <button type="button" class="btn danger" onclick={deleteStore}>{t(locale, "deleteStore")}</button>
    </div>
  </Modal>
{/if}
{#if confirmDisconnect}
  <Modal danger title={t(locale, "disconnectBot")} onclose={() => (confirmDisconnect = false)}>
    <p>{t(locale, "disconnectText")}</p>
    <div class="modal-actions">
      <button type="button" class="btn ghost" onclick={() => (confirmDisconnect = false)}>{t(locale, "cancel")}</button>
      <button type="button" class="btn danger" onclick={disconnectBot}>{t(locale, "disconnectBot")}</button>
    </div>
  </Modal>
{/if}
{#if confirmFaq}
  <Modal danger title={t(locale, "faqDeleteTitle")} onclose={() => (confirmFaq = null)}>
    <p>{t(locale, "faqDeleteText")}</p>
    <div class="modal-actions">
      <button type="button" class="btn ghost" onclick={() => (confirmFaq = null)}>{t(locale, "cancel")}</button>
      <button type="button" class="btn danger"
        onclick={() => { const faq = confirmFaq; confirmFaq = null; if (faq) void deleteFaq(faq); }}>{t(locale, "delete")}</button>
    </div>
  </Modal>
{/if}
