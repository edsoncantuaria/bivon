<script lang="ts">
  // Marca do Bivon: a letra B montada como duas abas de painel de partidas, com a dobradiça no meio.
  let { size = 28, bare = false }: { size?: number; bare?: boolean } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
  {#if !bare}<rect width="32" height="32" rx="6" fill="#12150A" />{/if}
  <path d="M8 6h9.2a4.6 4.6 0 0 1 0 9.2H8z" fill="#D2F03C" />
  <path d="M8 16.8h10.2a4.6 4.6 0 0 1 0 9.2H8z" fill="#D2F03C" />
</svg>
