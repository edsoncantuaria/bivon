<script lang="ts">
  // Marca do Bivon: selo quadrado oliva com o B geométrico em branco.
  let { size = 28 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <rect width="64" height="64" rx="10" fill="#435A14" />
  <path d="M18 13h17a9 9 0 0 1 0 18H18z" fill="#FFFFFF" />
  <path d="M18 33h19a9 9 0 0 1 0 18H18z" fill="#FFFFFF" />
</svg>
