<script module lang="ts">
  // trava a rolagem da página enquanto houver ao menos um modal aberto
  let openModals = 0;
  function lockBody() {
    openModals += 1;
    document.body.classList.add("modal-open");
    return () => {
      openModals -= 1;
      if (openModals === 0) document.body.classList.remove("modal-open");
    };
  }
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "./Icon.svelte";
  let { title, onclose, children, danger = false }: {
    title: string; onclose: () => void; children: Snippet; danger?: boolean;
  } = $props();
  $effect(lockBody);
  function onKey(event: KeyboardEvent) {
    if (event.key === "Escape") onclose();
  }
</script>

<svelte:window onkeydown={onKey} />
<div class="modal-backdrop" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class="modal" class:danger role="dialog" aria-modal="true" aria-label={title}>
    <div class="modal-head">
      <h2>{title}</h2>
      <button type="button" class="icon-btn" aria-label="×" onclick={onclose}><Icon name="x" size={18} /></button>
    </div>
    {@render children()}
  </div>
</div>
