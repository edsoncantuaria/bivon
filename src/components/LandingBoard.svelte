<script lang="ts">
  // Prova do hero: painel de remessas em largura total, uma linha por pedido.
  // Um pedido avança de etapa por vez; com reduced-motion o painel fica estático.
  import { onDestroy } from "svelte";
  import { t, type Key, type Locale } from "../lib/i18n";
  import { formatMoney } from "../../shared/core";
  import { whenVisible } from "../lib/reveal";
  import ChannelMark from "./ChannelMark.svelte";
  import StageFocus from "./StageFocus.svelte";

  let { locale }: { locale: Locale } = $props();
  const ORDER = ["recebido", "preparando", "saiu", "entregue"] as const;
  const rows = $state([
    { id: "0412", name: "boardName1", item: "proofItem1", qty: 2, cents: 2900, time: "12:04", channel: "whatsapp" as const, step: 2 },
    { id: "0413", name: "boardName2", item: "proofItem2", qty: 3, cents: 2700, time: "12:11", channel: "whatsapp" as const, step: 1 },
    { id: "0414", name: "boardName3", item: "proofItem3", qty: 1, cents: 2000, time: "12:18", channel: "telegram" as const, step: 0 },
    { id: "0415", name: "boardName4", item: "proofItem1", qty: 1, cents: 1200, time: "12:26", channel: "telegram" as const, step: 1 },
  ]);
  let timer = 0;
  let turn = 0;
  let fresh = $state("");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function advance() {
    const row = rows[turn % rows.length];
    turn += 1;
    if (!row) return;
    row.step = row.step >= 3 ? 0 : row.step + 1;
    fresh = row.id;
  }
  function start() {
    if (reduced || timer) return;
    timer = window.setInterval(advance, 2800);
  }
  onDestroy(() => window.clearInterval(timer));
</script>

<section class="board" aria-label={t(locale, "boardTitle")} use:whenVisible={start}>
  <header class="board-head">
    <div class="board-heading">
      <strong>{t(locale, "boardTitle")}</strong>
      <span class="board-note">{t(locale, "boardNote")}</span>
    </div>
    <span class="board-live"><i aria-hidden="true"></i>{t(locale, "boardLive")}</span>
  </header>
  <div class="board-cols" aria-hidden="true">
    <span>{t(locale, "order")}</span><span>{t(locale, "customer")}</span><span>{t(locale, "channelFilter")}</span>
    <span>{t(locale, "boardItems")}</span><span class="num">{t(locale, "total")}</span><span>{t(locale, "status")}</span>
  </div>
  <ul class="board-rows">
    {#each rows as row (row.id)}
      <li class:fresh={fresh === row.id}>
        <span class="board-id mono">#{row.id}</span>
        <span class="board-who"><strong>{t(locale, row.name as Key)}</strong><small class="mono">{row.time}</small></span>
        <span class="board-channel"><ChannelMark channel={row.channel} /></span>
        <span class="board-items">{row.qty}× {t(locale, row.item as Key)}</span>
        <span class="board-value money">{formatMoney(row.cents, locale)}</span>
        <StageFocus {locale} status={ORDER[row.step] ?? "recebido"} />
      </li>
    {/each}
  </ul>
</section>
