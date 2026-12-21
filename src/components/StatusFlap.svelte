<script lang="ts">
  import { t, type Key, type Locale } from "../lib/i18n";
  import Flap from "./Flap.svelte";
  let { locale, status, size = "sm" }: { locale: Locale; status: string; size?: "sm" | "lg" | "xl" } = $props();
</script>

<Flap text={t(locale, `flap_${status}` as Key)} width={10} tone="t-{status} {size}"
  label={t(locale, `status_${status}` as Key)} />
