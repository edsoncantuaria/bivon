<script lang="ts">
  import { api, ApiError, json, type Conversation, type Message, type Order, type Store } from "../lib/api";
  import { errorText, t, type Locale } from "../lib/i18n";
  import OrderTicket from "./OrderTicket.svelte";

  let { locale, store, providers, toast, onGoCatalog }: {
    locale: Locale; store: Store;
    providers: { stripe: boolean; mercadopago: boolean };
    toast: (msg: string) => void;
    onGoCatalog?: () => void;
  } = $props();

  let conversations = $state<Conversation[]>([]);
  let selectedId = $state<number | null>(null);
  let messages = $state<Message[]>([]);
  let orders = $state<Order[]>([]);
  let mode = $state("bot");
  let replyText = $state("");
  let error = $state("");
  let loading = $state(true);
  let orderOpen = $state(false);
  let showAllMessages = $state(false);

  const selected = $derived(conversations.find((c) => c.id === selectedId) ?? null);
  const visibleMessages = $derived(showAllMessages ? messages : messages.slice(-6));
  const senderLabel = (sender: string) =>
    sender === "customer" ? t(locale, "senderCustomer")
    : sender === "ai" ? t(locale, "senderAi")
    : sender === "owner" ? t(locale, "senderOwner")
    : t(locale, "senderBot");
  const shortTime = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const dayKey = (iso: string) => new Date(iso).toDateString();
  const dayLabel = (iso: string) => new Date(iso).toLocaleDateString(locale);

  type TextPart = { text: string; url?: string };
  function linkParts(text: string): TextPart[] {
    return text
      .split(/(https?:\/\/\S+)/g)
      .filter(Boolean)
      .map((part) => (/^https?:\/\//.test(part) ? { text: part, url: part } : { text: part }));
  }
  const linkLabel = (url: string) =>
    url.includes("checkout") ? t(locale, "openCheckout") : t(locale, "openLink");

  async function loadList(selectFirst = false) {
    try {
      const data = await api<{ conversations: Conversation[] }>(`/api/stores/${store.id}/conversations`);
      conversations = data.conversations;
      if (selectFirst && conversations.length > 0 && selectedId === null) {
        await select((conversations[0] as Conversation).id);
      }
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    } finally {
      loading = false;
    }
  }
  async function select(id: number) {
    selectedId = id;
    error = "";
    try {
      const data = await api<{ conversation: Conversation; messages: Message[]; orders: Order[] }>(
        `/api/conversations/${id}`);
      messages = data.messages;
      orders = data.orders;
      mode = data.conversation.mode;
      conversations = conversations.map((c) => (c.id === id ? { ...c, unread: 0, mode } : c));
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  async function sendReply(event: Event) {
    event.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    error = "";
    try {
      await api(`/api/conversations/${selectedId}/reply`, json({ text: replyText }));
      replyText = "";
      mode = "human";
      toast(t(locale, "toastReplySent"));
      await select(selectedId);
      await loadList();
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  async function setMode(next: string) {
    if (!selectedId) return;
    error = "";
    try {
      await api(`/api/conversations/${selectedId}/mode`, json({ mode: next }));
      mode = next;
      toast(t(locale, next === "human" ? "toastModeHuman" : "toastModeBot"));
      await loadList();
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  function onOrderChanged(order: Order) {
    orders = orders.map((o) => (o.id === order.id ? order : o));
  }
  $effect(() => {
    void store.id;
    selectedId = null;
    void loadList(true);
  });
</script>

<section class="conversas">
  <aside class="conv-rail" aria-label={t(locale, "conversations")}>
    <h2>{t(locale, "welcomeBack")}</h2>
    {#if loading}<p class="muted">{t(locale, "loading")}</p>
    {:else if conversations.length === 0}
      <div class="empty-block">
        <p class="empty-note">{t(locale, "inboxEmpty")}</p>
        {#if onGoCatalog}
          <button type="button" class="btn primary" onclick={onGoCatalog}>{t(locale, "openCatalog")}</button>
        {/if}
      </div>
    {/if}
    <div class="conv-list">
      {#each conversations as conv (conv.id)}
        <button type="button" class="conv-item" class:active={conv.id === selectedId}
          onclick={() => select(conv.id)}>
          <span class="conv-node" aria-hidden="true"></span>
          <span class="conv-meta">
            <strong>{conv.customerName || conv.chatId}</strong>
            <small>{conv.mode === "human" ? t(locale, "modeHuman") : t(locale, "modeBot")}
              {#if conv.username} · @{conv.username}{/if}</small>
          </span>
          {#if conv.unread > 0}<span class="unread-badge">{conv.unread}</span>{/if}
        </button>
      {/each}
    </div>
  </aside>

  <div class="thread-pane">
    {#if error}<p class="form-error" role="alert">{error}</p>{/if}
    {#if !selected}
      <p class="empty-note big-note">{t(locale, "selectConversation")}</p>
    {:else}
      <header class="thread-head">
        <div class="thread-title">
          <h3>{selected.customerName || selected.chatId}</h3>
          {#if orders.length > 0}
            <button type="button" class="order-badge" aria-expanded={orderOpen}
              onclick={() => (orderOpen = true)}>{t(locale, "viewOrder")} ({orders.length})</button>
          {/if}
          <span class="mode-chip" class:human={mode === "human"}>
            {mode === "human" ? t(locale, "modeHuman") : t(locale, "modeBot")}
          </span>
        </div>
        <div class="thread-actions">
          {#if mode === "human"}
            <button type="button" class="btn ghost" onclick={() => setMode("bot")}>{t(locale, "returnBot")}</button>
          {:else}
            <button type="button" class="btn primary" onclick={() => setMode("human")}>{t(locale, "takeOver")}</button>
          {/if}
        </div>
      </header>
      <div class="thread">
        <div class="thread-fio" aria-hidden="true"></div>
        {#if !showAllMessages && messages.length > 6}
          <button type="button" class="btn ghost thread-more" onclick={() => (showAllMessages = true)}>{t(locale, "previousMessages")} ({messages.length - 6})</button>
        {/if}
        {#each visibleMessages as message, i (message.id)}
          {#if i === 0 || dayKey(message.createdAt) !== dayKey(visibleMessages[i - 1]?.createdAt ?? message.createdAt)}
            <p class="day-break">{dayLabel(message.createdAt)}</p>
          {/if}
          <div class="msg" class:out={message.direction === "out"}>
            <span class="msg-node" aria-hidden="true"></span>
            <div class="msg-body">
              <small>{senderLabel(message.sender)} · {shortTime(message.createdAt)}</small>
              <p>{#each linkParts(message.text) as part, j (j)}{#if part.url}<a class="msg-link" href={part.url} target="_blank" rel="noopener">{linkLabel(part.url)}</a>{:else}{part.text}{/if}{/each}</p>
            </div>
          </div>
        {/each}
      </div>
      <form class="reply-box" onsubmit={sendReply}>
        <label class="visually-hidden" for="reply-text">{t(locale, "sendReply")}</label>
        <textarea id="reply-text" bind:value={replyText} rows="2"
          placeholder={t(locale, "replyPlaceholder")}></textarea>
        <button type="submit" class="btn primary" disabled={!replyText.trim()}>{t(locale, "sendReply")}</button>
      </form>
    {/if}
  </div>

  <aside class="ficha-pane order-drawer" class:open={orderOpen} aria-hidden={!orderOpen}>
    <div class="drawer-head">
      <h3>{t(locale, "lastOrders")}</h3>
      <button type="button" class="btn ghost" onclick={() => (orderOpen = false)}>{t(locale, "close")}</button>
    </div>
    {#if orders.length === 0}
      <p class="empty-note">{t(locale, "noOrdersHere")}</p>
    {:else}
      {#each orders as order (order.id)}
        <OrderTicket {locale} {order} {providers} {toast} onchanged={onOrderChanged} />
      {/each}
    {/if}
  </aside>
</section>
