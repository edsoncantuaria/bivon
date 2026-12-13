<script lang="ts">
  import { api, type AppConfig, type Store, type User } from "./lib/api";
  import { t, type Locale } from "./lib/i18n";
  import { normalizeLocale } from "../shared/core";
  import Landing from "./components/Landing.svelte";
  import Auth from "./components/Auth.svelte";
  import Conversas from "./components/Conversas.svelte";
  import Catalogo from "./components/Catalogo.svelte";
  import Pedidos from "./components/Pedidos.svelte";
  import Loja from "./components/Loja.svelte";
  import Cobranca from "./components/Cobranca.svelte";
  import Picker from "./components/Picker.svelte";
  import LanguagePicker from "./components/LanguagePicker.svelte";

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
  const resetToken = new URLSearchParams(location.search).get("reset") ?? "";
  if (resetToken) screen = "auth";

  const store = $derived(stores.find((s) => s.id === storeId) ?? null);
  const providers = $derived(config?.providers ?? { stripe: false, mercadopago: false });
  const nav = [
    { id: "conversas", label: "conversations", icon: "◉" },
    { id: "catalogo", label: "catalog", icon: "▦" },
    { id: "pedidos", label: "orders", icon: "▤" },
    { id: "loja", label: "store", icon: "⌂" },
    { id: "cobranca", label: "billing", icon: "◈" },
  ] as const;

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
  $effect(() => {
    document.documentElement.lang = locale;
    void (async () => {
      try {
        config = await api<AppConfig>("/api/config");
        await refreshMe();
      } finally {
        loading = false;
      }
    })();
  });
  async function onAuth(next: User) {
    user = next;
    screen = "app";
    history.replaceState(null, "", location.pathname);
    await refreshMe();
    view = stores.length === 0 ? "loja" : "conversas";
  }
  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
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

{#if !user}
<div class="locale-corner">
  <LanguagePicker label={t(locale, "language")} value={locale} onchange={setLocale} options={[
    { value: "pt-BR", code: "PT", name: "Português" },
    { value: "en", code: "EN", name: "English" },
    { value: "es", code: "ES", name: "Español" },
  ]} />
</div>
{/if}

{#if loading}
  <main class="auth-wrap"><p class="muted">{t(locale, "loading")}</p></main>
{:else if !user && screen === "auth"}
  <Auth {locale} initialMode={authMode} {resetToken} onauth={onAuth}
    onback={() => (screen = "landing")} />
{:else if !user}
  <Landing {locale} {config}
    onstart={() => { authMode = "register"; screen = "auth"; }}
    onlogin={() => { authMode = "login"; screen = "auth"; }} />
{:else}
  <div class="shell">
    <aside class="rail">
      <div class="rail-brand">
        <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="brand-name">Bivon</span>
      </div>
      {#if stores.length > 0}
        <Picker label={t(locale, "chooseStore")} value={String(storeId ?? "")}
          onchange={(value) => { storeId = Number(value); }}
          options={stores.map((s) => ({ value: String(s.id), label: s.name }))} />
        <button type="button" class="btn ghost rail-new"
          onclick={() => { storeId = null; view = "loja"; }}>{t(locale, "newStore")}</button>
      {/if}
      <nav class="rail-nav" aria-label="Bivon">
        <span class="rail-fio" aria-hidden="true"></span>
        {#each nav as item (item.id)}
          <button type="button" class="rail-item" class:active={view === item.id}
            aria-current={view === item.id ? "page" : undefined}
            onclick={() => (view = item.id)}>
            <span class="rail-node" aria-hidden="true">{item.icon}</span>
            <span>{t(locale, item.label)}</span>
          </button>
        {/each}
      </nav>
      <div class="rail-locale">
        <LanguagePicker align="start" drop="up" label={t(locale, "language")} value={locale} onchange={setLocale} options={[
          { value: "pt-BR", code: "PT", name: "Português" },
          { value: "en", code: "EN", name: "English" },
          { value: "es", code: "ES", name: "Español" },
        ]} />
      </div>
      <div class="rail-user">
        <span>{user.name}</span>
        <button type="button" class="link-btn" onclick={logout}>{t(locale, "logout")}</button>
      </div>
    </aside>

    <main class="main-pane">
      {#if view === "loja" || !store}
        <Loja {locale} {store} {config} {toast} onSaved={onStoreSaved} onDeleted={onStoreDeleted} />
      {:else if view === "conversas"}
        <Conversas {locale} {store} {providers} {toast} />
      {:else if view === "catalogo"}
        <Catalogo {locale} {store} {toast} />
      {:else if view === "pedidos"}
        <Pedidos {locale} {store} {providers} {toast} />
      {:else if view === "cobranca"}
        <Cobranca {locale} {user} {config} {toast} />
      {/if}
    </main>

    <nav class="bottom-bar" aria-label="Bivon">
      {#each nav as item (item.id)}
        <button type="button" class:active={view === item.id}
          aria-current={view === item.id ? "page" : undefined}
          onclick={() => (view = item.id)}>
          <span aria-hidden="true">{item.icon}</span>
          <small>{t(locale, item.label)}</small>
        </button>
      {/each}
    </nav>
  </div>
{/if}

<div class="toast-stack" aria-live="polite">
  {#each toasts as item (item.id)}
    <p class="toast"><span class="fio-dot" aria-hidden="true"></span>{item.text}</p>
  {/each}
</div>
