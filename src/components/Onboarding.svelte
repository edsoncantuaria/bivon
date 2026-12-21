<script lang="ts">
  import Check from "@lucide/svelte/icons/check";
  import { t, type Key, type Locale } from "../lib/i18n";
  import type { Counters, Store } from "../lib/api";

  let { locale, store, counters, onview }: {
    locale: Locale; store: Store; counters: Counters | null; onview: (id: string) => void;
  } = $props();

  const steps = $derived([
    { key: "onbStore", text: "onbStoreText", done: true, view: "loja" },
    { key: "onbWa", text: "onbWaText", done: store.channels.whatsapp !== "disconnected", view: "loja" },
    { key: "onbItem", text: "onbItemText", done: (counters?.items ?? 0) > 0, view: "catalogo" },
    { key: "onbFaq", text: "onbFaqText", done: (counters?.faqs ?? 0) > 0, view: "loja" },
    { key: "onbTest", text: "onbTestText", done: (counters?.conversations ?? 0) > 0, view: "" },
  ] as const);
  const current = $derived(steps.findIndex((s) => !s.done));
</script>

<div class="empty-block">
  <h3>{t(locale, "onbTitle")}</h3>
  <p class="muted">{t(locale, "onbText")}</p>
  <ol class="steps">
    {#each steps as step, i (step.key)}
      <li class="step" class:done={step.done}>
        <span class="step-mark" aria-hidden="true">{#if step.done}<Check size={15} />{:else}{i + 1}{/if}</span>
        <span class="step-text"><strong>{t(locale, step.key as Key)}</strong><small>{t(locale, step.text as Key)}</small></span>
        {#if i === current && step.view}
          <button type="button" class="btn primary" onclick={() => onview(step.view)}>{t(locale, "onbGo")}</button>
        {/if}
      </li>
    {/each}
  </ol>
</div>
