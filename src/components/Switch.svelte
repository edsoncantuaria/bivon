<script lang="ts">
  let { checked = $bindable(), label, onchange }: {
    checked: boolean; label: string; onchange?: (value: boolean) => void;
  } = $props();
  function toggle() {
    checked = !checked;
    onchange?.(checked);
  }
</script>

<button type="button" class="switch" role="switch" aria-checked={checked} onclick={toggle}>
  <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
  <span>{label}</span>
</button>
