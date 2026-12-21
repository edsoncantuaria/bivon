<script lang="ts">
  // Prova do hero: painel de pedidos como o da loja, em cartão claro e espaçado.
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
  <ul class="board-rows">
    {#each rows as row (row.id)}
      <li class:fresh={fresh === row.id}>
        <div class="board-row-top">
          <span class="board-avatar" aria-hidden="true">{t(locale, row.name as Key).charAt(0)}</span>
          <div class="board-who">
            <span class="board-name">{t(locale, row.name as Key)} <ChannelMark channel={row.channel} /></span>
            <span class="board-meta">{row.qty}× {t(locale, row.item as Key)} · #{row.id} · {row.time}</span>
          </div>
          <span class="board-value money">{formatMoney(row.cents, locale)}</span>
        </div>
        <StageFocus {locale} status={ORDER[row.step] ?? "recebido"} plain />
      </li>
    {/each}
  </ul>
</section>
