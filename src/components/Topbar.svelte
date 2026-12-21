<script lang="ts">
  import Inbox from "@lucide/svelte/icons/inbox";
  import PackageCheck from "@lucide/svelte/icons/package-check";
  import Tags from "@lucide/svelte/icons/tags";
  import SlidersHorizontal from "@lucide/svelte/icons/sliders-horizontal";
  import Wallet from "@lucide/svelte/icons/wallet";
  import LogOut from "@lucide/svelte/icons/log-out";
  import { t, type Key, type Locale } from "../lib/i18n";
  import type { Counters, Store, User } from "../lib/api";
  import BrandMark from "./BrandMark.svelte";
  import Picker from "./Picker.svelte";
  import LanguagePicker from "./LanguagePicker.svelte";

  let { locale, user, stores, storeId, view, counters, onview, onstore, onnewstore, onlocale, onlogout }: {
    locale: Locale; user: User; stores: Store[]; storeId: number | null; view: string;
    counters: Counters | null; onview: (id: string) => void; onstore: (id: number) => void;
    onnewstore: () => void; onlocale: (value: string) => void; onlogout: () => void;
  } = $props();

  const nav = [
    { id: "conversas", label: "conversations", icon: Inbox },
    { id: "pedidos", label: "orders", icon: PackageCheck },
    { id: "catalogo", label: "catalog", icon: Tags },
    { id: "loja", label: "store", icon: SlidersHorizontal },
    { id: "cobranca", label: "billing", icon: Wallet },
  ] as const;
  /* ponto de atenção sem número: a quantidade vive na tela do domínio (lista de conversas, ficha do pedido) */
  const badge = (id: string): Key | null => {
    if (!counters) return null;
    if (id === "conversas" && counters.unread > 0) return "unreadAria";
    if (id === "pedidos" && counters.newOrders > 0) return "newOrdersAria";
    return null;
  };
  const languages = [
    { value: "pt-BR", code: "PT", name: "Português" },
    { value: "en", code: "EN", name: "English" },
    { value: "es", code: "ES", name: "Español" },
  ];
</script>

<header class="topbar">
  <span class="brand"><BrandMark size={26} bare /> Bivon</span>
  {#if stores.length > 0}
    <Picker label={t(locale, "chooseStore")} value={String(storeId ?? "")}
      onchange={(value) => onstore(Number(value))}
      extraLabel={t(locale, "newStore")} onextra={onnewstore}
      options={stores.map((s) => ({ value: String(s.id), label: s.name }))} />
  {/if}
  <nav class="tabs" aria-label="Bivon">
    {#each nav as item (item.id)}
      {@const b = badge(item.id)}
      <button type="button" class="tab" aria-current={view === item.id ? "page" : undefined}
        aria-label={b ? `${t(locale, item.label)} · ${t(locale, b)}` : t(locale, item.label)}
        onclick={() => onview(item.id)}>
        <item.icon size={17} aria-hidden="true" />
        <span class="tab-label">{t(locale, item.label)}</span>
        {#if b}<span class="attention" aria-hidden="true"></span>{/if}
      </button>
    {/each}
  </nav>
  <div class="topbar-end">
    <LanguagePicker label={t(locale, "language")} value={locale} onchange={onlocale} options={languages} />
    <span class="user-chip">{user.name}</span>
    <button type="button" class="icon-btn" aria-label={t(locale, "logout")}
      onclick={onlogout}><LogOut size={18} aria-hidden="true" /></button>
  </div>
</header>

<nav class="bottom-bar" aria-label="Bivon">
  {#each nav as item (item.id)}
    {@const b = badge(item.id)}
    <button type="button" aria-current={view === item.id ? "page" : undefined}
      aria-label={b ? `${t(locale, item.label)} · ${t(locale, b)}` : t(locale, item.label)}
      onclick={() => onview(item.id)}>
      <item.icon size={20} aria-hidden="true" />
      <small>{t(locale, item.label)}</small>
      {#if b}<span class="attention" aria-hidden="true"></span>{/if}
    </button>
  {/each}
</nav>
