<script lang="ts">
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import Check from "@lucide/svelte/icons/check";
  import brFlag from "../assets/flags/br.svg";
  import usFlag from "../assets/flags/us.svg";
  import esFlag from "../assets/flags/es.svg";

  // Bandeiras flag-icons 4x3 (lipis, MIT) embutidas no repo: pt-BR=Brasil, EN=EUA, ES=Espanha.
  const FLAGS: Record<string, string> = { PT: brFlag, EN: usFlag, ES: esFlag };
  interface Option { value: string; code: string; name: string }
  let { label, value = $bindable(), options, onchange, align = "end", caption = "", drop = "down" }: {
    label: string; value: string; options: Option[];
    onchange?: (value: string) => void; align?: "start" | "end"; caption?: string; drop?: "down" | "up";
  } = $props();
  let open = $state(false);
  let root: HTMLDivElement | undefined = $state();
  const current = $derived(options.find((o) => o.value === value) ?? { value, code: "PT", name: value });
  function pick(option: Option) {
    value = option.value;
    open = false;
    onchange?.(option.value);
  }
  function onWindowClick(event: MouseEvent) {
    if (open && root && !root.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onclick={onWindowClick}
  onkeydown={(event) => { if (event.key === "Escape") open = false; }} />

<div class="lang-picker" class:lang-picker-start={align === "start"}
  class:lang-picker-field={caption !== ""} class:lang-picker-up={drop === "up"} bind:this={root}>
  {#if caption}<span class="field-label">{caption}</span>{/if}
  <button type="button" class="lang-btn" aria-haspopup="listbox" aria-expanded={open}
    aria-label={`${label}: ${current.name}`} onclick={() => (open = !open)}>
    <img class="lang-flag" src={FLAGS[current.code]} alt="" width="20" height="15" />
    <span class="lang-code">{current.code}</span>
    <ChevronDown size={14} aria-hidden="true" />
  </button>
  {#if open}
    <ul class="lang-list" role="listbox" aria-label={label}>
      {#each options as option (option.value)}
        <li>
          <button type="button" role="option" aria-selected={option.value === value}
            aria-label={option.name} class="lang-option" class:is-active={option.value === value}
            onclick={() => pick(option)}>
            <img class="lang-flag" src={FLAGS[option.code]} alt="" width="20" height="15" />
            <span class="lang-code">{option.code}</span>
            <span class="lang-check" aria-hidden="true">{#if option.value === value}<Check size={14} />{/if}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
