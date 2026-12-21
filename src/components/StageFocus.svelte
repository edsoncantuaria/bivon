<script lang="ts">
  // Progresso do pedido: pílula com o estado atual e trilha de quatro segmentos.
  // Legível sobre fundo escuro (padrão) e claro (plain); sem moldura nem texto miúdo.
  import { t, type Key, type Locale } from "../lib/i18n";
  let { locale, status, size = "md", plain = false }: {
    locale: Locale; status: string; size?: "sm" | "md" | "lg"; plain?: boolean;
  } = $props();
  const STAGES = ["recebido", "preparando", "saiu", "entregue"] as const;
  const index = $derived(STAGES.indexOf(status as (typeof STAGES)[number]));
  const label = $derived(
    index < 0 ? t(locale, "flap_cancelado") : t(locale, `status_${status}` as Key),
  );
</script>

<span class="stage {size} t-{status}" class:plain role="img" aria-label={label}>
  <span class="stage-pill" aria-hidden="true"><i class="stage-dot"></i>{label}</span>
  <span class="stage-track" aria-hidden="true">
    {#each STAGES as stage, i (stage)}
      <i class="stage-seg" class:done={index >= 0 && i <= index}></i>
    {/each}
  </span>
</span>
