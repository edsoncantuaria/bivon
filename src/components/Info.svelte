<script lang="ts">
  import InfoIcon from "@lucide/svelte/icons/info";
  let { text, label }: { text: string; label: string } = $props();
  let open = $state(false);
</script>

<span class="info-wrap">
  <button type="button" class="info-btn" aria-label={label} aria-expanded={open}
    onclick={() => (open = !open)}><InfoIcon size={16} aria-hidden="true" /></button>
  {#if open}
    <span class="info-pop" role="note">{text}</span>
  {/if}
</span>
