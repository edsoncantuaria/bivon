<script lang="ts">
  import CircleDot from "@lucide/svelte/icons/circle-dot";
  import Timer from "@lucide/svelte/icons/timer";
  import Truck from "@lucide/svelte/icons/truck";
  import CircleCheck from "@lucide/svelte/icons/circle-check";
  import CircleX from "@lucide/svelte/icons/circle-x";
  import { t, type Key, type Locale } from "../lib/i18n";
  let { locale, status }: { locale: Locale; status: string } = $props();
  const ICONS = { recebido: CircleDot, preparando: Timer, saiu: Truck, entregue: CircleCheck, cancelado: CircleX } as const;
  const Icon = $derived(ICONS[status as keyof typeof ICONS] ?? CircleDot);
</script>

<span class="status-badge st-{status}"><Icon size={14} aria-hidden="true" />{t(locale, `status_${status}` as Key)}</span>
