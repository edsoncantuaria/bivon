<script lang="ts">
  import { tick } from "svelte";
  import { t, type Locale } from "../lib/i18n";
  import Icon from "./Icon.svelte";

  let { locale, name, view, onview, onlogout }: {
    locale: Locale; name: string; view: string; onview: (id: string) => void; onlogout: () => void;
  } = $props();

  let open = $state(false);
  let root: HTMLDivElement | undefined = $state();
  let trigger: HTMLButtonElement | undefined = $state();

  const items = () => [...(root?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
  async function show() {
    open = true;
    await tick();
    items()[0]?.focus();
  }
  function close(refocus = false) {
    open = false;
    if (refocus) trigger?.focus();
  }
  function choose(action: () => void) {
    close(true);
    action();
  }
  function onKey(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === "Escape") return close(true);
    if (event.key === "Tab") return close();
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "ArrowDown" ? at + 1 : event.key === "ArrowUp" ? at - 1
      : event.key === "Home" ? 0 : event.key === "End" ? list.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    list[(next + list.length) % list.length]?.focus();
  }
  function onOutside(event: MouseEvent) {
    if (open && root && !root.contains(event.target as Node)) close();
  }
</script>

<svelte:window onclick={onOutside} onkeydown={onKey} />

<div class="account" bind:this={root}>
  <button type="button" class="account-btn" bind:this={trigger} aria-haspopup="menu" aria-expanded={open}
    aria-label={`${t(locale, "menuUser")}: ${name}`} onclick={() => (open ? close() : void show())}>
    <Icon name="user" size={18} />
    <span class="user-chip">{name}</span>
    <Icon name="chevronDown" size={14} />
  </button>
  {#if open}
    <div class="account-menu" role="menu" aria-label={t(locale, "menuUser")}>
      <button type="button" role="menuitem" aria-current={view === "cobranca" ? "page" : undefined}
        onclick={() => choose(() => onview("cobranca"))}><Icon name="wallet" size={17} />{t(locale, "billing")}</button>
      <button type="button" role="menuitem" onclick={() => choose(onlogout)}>
        <Icon name="logOut" size={17} />{t(locale, "logout")}</button>
    </div>
  {/if}
</div>
