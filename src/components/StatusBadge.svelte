<script lang="ts">
  import Icon from "./Icon.svelte";
  import { t, type Key, type Locale } from "../lib/i18n";
  let { locale, status }: { locale: Locale; status: string } = $props();
  const ICONS = { recebido: "circle", preparando: "timer", saiu: "truck", entregue: "checkCircle", cancelado: "xCircle" } as const;
  const icon = $derived(ICONS[status as keyof typeof ICONS] ?? "circle");
</script>

<span class="status-badge st-{status}"><Icon name={icon} size={14} />{t(locale, `status_${status}` as Key)}</span>
