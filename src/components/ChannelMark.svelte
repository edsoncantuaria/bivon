<script lang="ts">
  import MessageCircle from "@lucide/svelte/icons/message-circle";
  import Send from "@lucide/svelte/icons/send";
  import type { ChannelType } from "../lib/api";

  let { channel, compact = false }: { channel: ChannelType; compact?: boolean } = $props();
  const label = $derived(channel === "whatsapp" ? "WhatsApp" : "Telegram");
</script>

<span class="channel-mark" class:wa={channel === "whatsapp"} class:compact>
  {#if channel === "whatsapp"}<MessageCircle size={13} aria-hidden="true" />{:else}<Send size={13} aria-hidden="true" />{/if}
  <span class:visually-hidden={compact}>{label}</span>
</span>
