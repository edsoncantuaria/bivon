<script lang="ts">
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  interface Option { value: string; label: string }
  let { label, value = $bindable(), options, onchange, extraLabel, onextra }: {
    label: string; value: string; options: Option[];
    onchange?: (value: string) => void;
    extraLabel?: string; onextra?: () => void;
  } = $props();
  let open = $state(false);
  const current = $derived(options.find((o) => o.value === value)?.label ?? value);
  function pick(option: Option) {
    value = option.value;
    open = false;
    onchange?.(option.value);
  }
</script>

<div class="picker">
  <span class="field-label" id={`lbl-${label}`}>{label}</span>
  <button type="button" class="picker-btn" aria-haspopup="listbox" aria-expanded={open}
    aria-labelledby={`lbl-${label}`} onclick={() => (open = !open)}>
    <span>{current}</span><ChevronDown size={16} aria-hidden="true" />
  </button>
  {#if open}
    <div class="picker-list" role="listbox" aria-label={label}>
      {#each options as option (option.value)}
        <button type="button" role="option" aria-selected={option.value === value}
          class:active={option.value === value} onclick={() => pick(option)}>
          {option.label}
        </button>
      {/each}
      {#if extraLabel}
        <button type="button" class="picker-extra" onclick={() => { open = false; onextra?.(); }}>{extraLabel}</button>
      {/if}
    </div>
  {/if}
</div>
