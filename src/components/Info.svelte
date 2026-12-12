<script lang="ts">
  let { text, label }: { text: string; label: string } = $props();
  let open = $state(false);
</script>

<span class="info-wrap">
  <button type="button" class="info-btn" aria-label={label} aria-expanded={open}
    onclick={() => (open = !open)}>ⓘ</button>
  {#if open}
    <span class="info-pop" role="note">{text}</span>
  {/if}
</span>
