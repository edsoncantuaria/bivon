<script lang="ts">
  import type { Snippet } from "svelte";
  import X from "@lucide/svelte/icons/x";
  let { title, onclose, children, danger = false }: {
    title: string; onclose: () => void; children: Snippet; danger?: boolean;
  } = $props();
  function onKey(event: KeyboardEvent) {
    if (event.key === "Escape") onclose();
  }
</script>

<svelte:window onkeydown={onKey} />
<div class="modal-backdrop" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class="modal" class:danger role="dialog" aria-modal="true" aria-label={title}>
    <div class="modal-head">
      <h2>{title}</h2>
      <button type="button" class="icon-btn" aria-label="×" onclick={onclose}><X size={18} aria-hidden="true" /></button>
    </div>
    {@render children()}
  </div>
</div>
