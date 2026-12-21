<script lang="ts">
  import { onDestroy } from "svelte";
  import { t, type Key, type Locale } from "../lib/i18n";
  import { whenVisible } from "../lib/reveal";
  import StageFocus from "./StageFocus.svelte";

  let { locale }: { locale: Locale } = $props();
  const ORDER = ["recebido", "preparando", "saiu", "entregue"] as const;
  const rows = $state([
    { id: "0412", item: "proofItem1", qty: 2, step: 2 },
    { id: "0413", item: "proofItem2", qty: 3, step: 1 },
    { id: "0414", item: "proofItem3", qty: 1, step: 0 },
    { id: "0411", item: "proofItem1", qty: 1, step: 3 },
  ]);
  let timer = 0;
  let turn = 0;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function advance() {
    const row = rows[turn % rows.length];
    turn += 1;
    if (!row) return;
    row.step = row.step >= 3 ? 0 : row.step + 1;
  }
  function start() {
    if (reduced) return;
    timer = window.setInterval(advance, 2300);
  }
  onDestroy(() => window.clearInterval(timer));
</script>

<section class="board on-dark" aria-label={t(locale, "boardTitle")} use:whenVisible={start}>
  <header class="board-head">
    <strong>{t(locale, "boardTitle")}</strong>
    <span class="mono">{t(locale, "boardNote")}</span>
  </header>
  <ul class="board-rows">
    {#each rows as row (row.id)}
      <li>
        <span class="board-id mono">#{row.id}</span>
        <span class="board-item">{row.qty}× {t(locale, row.item as Key)}</span>
        <StageFocus {locale} status={ORDER[row.step] ?? "recebido"} />
      </li>
    {/each}
  </ul>
</section>
