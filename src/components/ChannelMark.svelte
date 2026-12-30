<script lang="ts">
  import Icon from "./Icon.svelte";
  import type { ChannelType } from "../lib/api";

  let { channel, compact = false }: { channel: ChannelType; compact?: boolean } = $props();
  const label = $derived(channel === "whatsapp" ? "WhatsApp" : "Telegram");
</script>

<span class="channel-mark" class:wa={channel === "whatsapp"} class:compact>
  {#if channel === "whatsapp"}<Icon name="chat" size={13} />{:else}<Icon name="send" size={13} />{/if}
  <span class:visually-hidden={compact}>{label}</span>
</span>
