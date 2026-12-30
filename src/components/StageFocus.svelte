<script lang="ts">
  // Quatro etapas do pedido com a moldura de foco em colchetes sobre a etapa atual.
  // A moldura anda por translateX e as demais etapas esmaecem por opacity.
  import { t, type Key, type Locale } from "../lib/i18n";
  let { locale, status, size = "md" }: { locale: Locale; status: string; size?: "sm" | "md" } = $props();
  const STAGES = ["recebido", "preparando", "saiu", "entregue"] as const;
  const index = $derived(STAGES.indexOf(status as (typeof STAGES)[number]));
  const label = $derived(
    index < 0 ? t(locale, "flap_cancelado") : t(locale, `status_${status}` as Key),
  );
</script>

<span class="stage {size} t-{status}" role="img" aria-label={label}>
  {#if index < 0}
    <span class="stage-off" aria-hidden="true">{label}</span>
  {:else}
    <span class="stage-track" aria-hidden="true">
      {#each STAGES as stage, i (stage)}
        <span class="stage-cell" class:current={i === index}>{t(locale, `flap_${stage}` as Key)}</span>
      {/each}
      <span class="stage-frame" style:transform="translateX({index * 100}%)"><b></b><b></b><b></b><b></b></span>
    </span>
  {/if}
</span>
