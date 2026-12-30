<script lang="ts">
  import { untrack } from "svelte";
  import { api, type AppConfig, type Counters, type Store, type User } from "./lib/api";
  import { errorText, t, type Locale } from "./lib/i18n";
  import { normalizeLocale } from "../shared/core";
  import Icon from "./components/Icon.svelte";
  import Landing from "./components/Landing.svelte";
  import Auth from "./components/Auth.svelte";
  import Conversas from "./components/Conversas.svelte";
  import Catalogo from "./components/Catalogo.svelte";
  import Pedidos from "./components/Pedidos.svelte";
  import Loja from "./components/Loja.svelte";
  import Cobranca from "./components/Cobranca.svelte";
  import Topbar from "./components/Topbar.svelte";

  let locale = $state<Locale>(normalizeLocale(localStorage.getItem("bivon-locale") ?? "pt-BR"));
  let user = $state<User | null>(null);
  let stores = $state<Store[]>([]);
  let storeId = $state<number | null>(null);
  let config = $state<AppConfig | null>(null);
  let view = $state("conversas");
  let screen = $state("landing");
  let authMode = $state("register");
  let toasts = $state<{ id: number; text: string }[]>([]);
  let loading = $state(true);
  let counters = $state<Counters | null>(null);
  let bootFailed = $state(false);
  const resetToken = new URLSearchParams(location.search).get("reset") ?? "";
  if (resetToken) screen = "auth";

  const store = $derived(stores.find((s) => s.id === storeId) ?? null);
  const providers = $derived(config?.providers ?? { stripe: false, mercadopago: false });

  function toast(text: string) {
    const id = Date.now() + Math.random();
    toasts = [...toasts, { id, text }];
    setTimeout(() => { toasts = toasts.filter((item) => item.id !== id); }, 4200);
  }
  function setLocale(value: string) {
    locale = normalizeLocale(value);
    localStorage.setItem("bivon-locale", locale);
    document.documentElement.lang = locale;
  }
  async function refreshMe() {
    const me = await api<{ user: User | null; stores: Store[] }>("/api/auth/me");
    user = me.user;
    stores = me.stores;
    if (storeId === null && stores.length > 0) storeId = (stores[0] as Store).id;
    if (user && stores.length === 0) view = "loja";
  }
  async function boot() {
    loading = true;
    bootFailed = false;
    try {
      config = await api<AppConfig>("/api/config");
      await refreshMe();
    } catch {
      // falha de rede ou do servidor não é logout: mostra o erro e deixa tentar de novo
      bootFailed = true;
    } finally {
      loading = false;
    }
  }
  $effect(() => { untrack(() => void boot()); });
  async function refreshCounters() {
    if (!storeId) { counters = null; return; }
    try { counters = await api<Counters>(`/api/stores/${storeId}/counters`); } catch { counters = null; }
  }
  $effect(() => {
    void storeId; void view;
    void refreshCounters();
    const id = window.setInterval(() => void refreshCounters(), 15000);
    return () => window.clearInterval(id);
  });
  async function onAuth(next: User) {
    user = next;
    screen = "app";
    history.replaceState(null, "", location.pathname);
    await refreshMe();
    view = stores.length === 0 ? "loja" : "conversas";
  }
  async function logout() {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      toast(errorText(locale, "network"));
      return;
    }
    user = null;
    stores = [];
    storeId = null;
    screen = "landing";
  }
  function onStoreSaved(saved: Store) {
    const exists = stores.some((s) => s.id === saved.id);
    stores = exists ? stores.map((s) => (s.id === saved.id ? saved : s)) : [...stores, saved];
    storeId = saved.id;
  }
  async function onStoreDeleted() {
    storeId = null;
    await refreshMe();
    view = stores.length === 0 ? "loja" : "conversas";
  }
</script>

{#if loading}
  <main class="auth-wrap"><p class="muted">{t(locale, "loading")}</p></main>
{:else if bootFailed}
  <main class="auth-wrap">
    <div class="auth-card" role="alert">
      <p class="form-error">{errorText(locale, "network")}</p>
      <button type="button" class="btn primary" onclick={boot}>{t(locale, "retry")}</button>
    </div>
  </main>
{:else if !user && screen === "auth"}
  <Auth {locale} initialMode={authMode} {resetToken} onauth={onAuth} onlocale={setLocale}
    onback={() => (screen = "landing")} />
{:else if !user}
  <Landing {locale} {config} onlocale={setLocale}
    onstart={() => { authMode = "register"; screen = "auth"; }}
    onlogin={() => { authMode = "login"; screen = "auth"; }} />
{:else}
  <div class="shell">
    <Topbar {locale} {user} {stores} {storeId} {view} {counters}
      onview={(id) => (view = id)} onstore={(id) => { storeId = id; }}
      onnewstore={() => { storeId = null; view = "loja"; }}
      onlocale={setLocale} onlogout={logout} />

    <main class="main-pane">
      {#if view === "loja" || !store}
        <Loja {locale} {store} {config} {toast} onSaved={onStoreSaved} onDeleted={onStoreDeleted}
          onchanged={refreshCounters} />
      {:else if view === "conversas"}
        <Conversas {locale} {store} {counters} {providers} {toast} onview={(id) => (view = id)} />
      {:else if view === "catalogo"}
        <Catalogo {locale} {store} {toast} />
      {:else if view === "pedidos"}
        <Pedidos {locale} {store} {providers} {toast} />
      {:else if view === "cobranca"}
        <Cobranca {locale} {user} {config} {toast} />
      {/if}
    </main>
  </div>
{/if}

<div class="toast-stack" aria-live="polite">
  {#each toasts as item (item.id)}
    <p class="toast"><Icon name="check" size={16} />{item.text}</p>
  {/each}
</div>
