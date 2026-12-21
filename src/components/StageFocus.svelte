<script lang="ts">
  // Etapas do pedido com moldura de foco: a moldura de colchetes desliza (translateX) até a etapa atual
  // e as demais ficam esmaecidas (opacity). Padrão de foco inspirado no TrueFocus do React Bits, reescrito.
  import { t, type Key, type Locale } from "../lib/i18n";
  let { locale, status, size = "md", plain = false }: {
    locale: Locale; status: string; size?: "sm" | "md" | "lg"; plain?: boolean;
  } = $props();
  const STAGES = ["recebido", "preparando", "saiu", "entregue"] as const;
  const index = $derived(STAGES.indexOf(status as (typeof STAGES)[number]));
</script>

<span class="stage {size} t-{status}" class:plain>
  <span class="visually-hidden">{t(locale, `status_${status}` as Key)}</span>
  {#if index < 0}
    <span class="stage-cancel" aria-hidden="true">{t(locale, "flap_cancelado")}</span>
  {:else}
    <span class="stage-row" aria-hidden="true">
      <i class="stage-frame" style="transform:translateX({index * 100}%)"><b></b><b></b><b></b><b></b></i>
      {#each STAGES as stage, i (stage)}
        <span class="stage-word" class:on={i === index}>{t(locale, `flap_${stage}` as Key)}</span>
      {/each}
    </span>
  {/if}
</span>
