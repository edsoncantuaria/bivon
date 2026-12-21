<script lang="ts">
  import { onDestroy } from "svelte";
  import { t, type Key, type Locale } from "../lib/i18n";
  import { whenVisible } from "../lib/reveal";
  import Flap from "./Flap.svelte";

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
  const statusKey = (step: number) => `flap_${ORDER[step]}` as Key;
</script>

<section class="board on-dark" aria-label={t(locale, "boardTitle")} use:whenVisible={start}>
  <header class="board-head">
    <strong>{t(locale, "boardTitle")}</strong>
    <span class="mono">{t(locale, "boardNote")}</span>
  </header>
  <div class="board-cols mono" aria-hidden="true">
    <span>{t(locale, "boardCol1")}</span><span>{t(locale, "boardCol2")}</span>
  </div>
  <ul class="board-rows">
    {#each rows as row (row.id)}
      <li>
        <span class="board-id mono">#{row.id}</span>
        <span class="board-item">{row.qty}× {t(locale, row.item as Key)}</span>
        <Flap text={t(locale, statusKey(row.step))} width={10}
          label={t(locale, `status_${ORDER[row.step]}` as Key)} tone="t-{ORDER[row.step]} xl" />
      </li>
    {/each}
  </ul>
</section>
