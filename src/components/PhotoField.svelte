<script lang="ts">
  import ImagePlus from "@lucide/svelte/icons/image-plus";
  import { t, type Locale } from "../lib/i18n";
  let { locale, label, existingUrl, file = $bindable(), removed = $bindable() }: {
    locale: Locale; label: string; existingUrl: string | null;
    file: File | null; removed: boolean;
  } = $props();
  let preview = $state<string | null>(null);
  let input: HTMLInputElement;
  function onChange(event: Event) {
    const chosen = (event.target as HTMLInputElement).files?.[0] ?? null;
    file = chosen;
    removed = false;
    if (preview) URL.revokeObjectURL(preview);
    preview = chosen ? URL.createObjectURL(chosen) : null;
  }
  function remove() {
    file = null;
    removed = true;
    if (preview) URL.revokeObjectURL(preview);
    preview = null;
    if (input) input.value = "";
  }
  const shown = $derived(preview ?? (removed ? null : existingUrl));
</script>

<div class="photo-field">
  <span class="field-label">{label}</span>
  <div class="photo-row">
    {#if shown}
      <img class="photo-preview" src={shown} alt={label} />
    {:else}
      <div class="photo-empty" aria-hidden="true"><ImagePlus size={24} /></div>
    {/if}
    <div class="photo-actions">
      <button type="button" class="btn ghost" onclick={() => input.click()}>
        {shown ? t(locale, "changePhoto") : t(locale, "choosePhoto")}
      </button>
      {#if shown}
        <button type="button" class="btn ghost danger-text" onclick={remove}>{t(locale, "removePhoto")}</button>
      {:else}
        <span class="muted small">{t(locale, "noPhoto")}</span>
      {/if}
      <span class="muted small">{t(locale, "photoHint")}</span>
    </div>
  </div>
  <input bind:this={input} class="visually-hidden" type="file" accept="image/png,image/jpeg,image/gif,image/webp"
    aria-label={label} onchange={onChange} />
</div>
