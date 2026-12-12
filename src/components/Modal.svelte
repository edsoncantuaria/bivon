<script lang="ts">
  import type { Snippet } from "svelte";
  let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet } = $props();
  function onKey(event: KeyboardEvent) {
    if (event.key === "Escape") onclose();
  }
</script>

<svelte:window onkeydown={onKey} />
<div class="modal-backdrop" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class="modal" role="dialog" aria-modal="true" aria-label={title}>
    <div class="modal-head">
      <h2>{title}</h2>
      <button type="button" class="icon-btn" aria-label="×" onclick={onclose}>×</button>
    </div>
    {@render children()}
  </div>
</div>
