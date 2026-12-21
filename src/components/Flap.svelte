<script lang="ts">
  import { untrack } from "svelte";
  // Painel de partidas: cada letra é uma placa de duas metades que vira quando o texto muda.
  // Só transform/opacity; com prefers-reduced-motion o texto troca sem animar.
  let { text, width = 0, label = text, tone = "" }: {
    text: string; width?: number; label?: string; tone?: string;
  } = $props();

  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const STEP_MS = 85;
  const target = $derived(text.toUpperCase().padEnd(Math.max(width, text.length), " "));
  let shown = $state<string[]>([]);
  let previous = $state<string[]>([]);
  let cells: HTMLElement[] = [];
  let timers: number[] = [];
  let ready = false;

  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clear = () => { for (const id of timers) window.clearTimeout(id); timers = []; };

  function flipCell(i: number, next: string) {
    previous[i] = shown[i] ?? " ";
    shown[i] = next;
    const cell = cells[i];
    if (!cell || reduced()) return;
    const opts = { duration: STEP_MS, easing: "ease-in", fill: "both" as const };
    cell.querySelector(".fl-ftop")?.animate(
      [{ transform: "rotateX(0deg)", opacity: 1 }, { transform: "rotateX(-90deg)", opacity: 0.6 }], opts);
    cell.querySelector(".fl-fbot")?.animate(
      [{ transform: "rotateX(90deg)", opacity: 0.6 }, { transform: "rotateX(0deg)", opacity: 1 }],
      { ...opts, delay: STEP_MS * 0.7 });
  }

  function run(chars: string[]) {
    clear();
    if (!ready || reduced()) {
      shown = chars; previous = chars; ready = true;
      return;
    }
    chars.forEach((ch, i) => {
      if ((shown[i] ?? " ") === ch) return;
      const hops = ch === " " ? 0 : 2 + (i % 3);
      for (let k = 0; k <= hops; k += 1) {
        const glyph = k === hops ? ch : (GLYPHS[Math.floor(Math.random() * GLYPHS.length)] ?? ch);
        timers.push(window.setTimeout(() => flipCell(i, glyph), i * 38 + k * STEP_MS * 1.25));
      }
    });
  }
  $effect(() => {
    const chars = target.split("");
    untrack(() => run(chars));
    return clear;
  });
</script>

<span class="flap {tone}">
  <span class="visually-hidden">{label}</span>
  <span class="flap-row" aria-hidden="true">
    {#each { length: target.length }, i (i)}
      <span class="fl-cell" class:fl-blank={(shown[i] ?? " ") === " "} bind:this={cells[i]}>
        <span class="fl-top"><b>{shown[i] ?? " "}</b></span>
        <span class="fl-bot"><b>{previous[i] ?? " "}</b></span>
        <span class="fl-ftop"><b>{previous[i] ?? " "}</b></span>
        <span class="fl-fbot"><b>{shown[i] ?? " "}</b></span>
      </span>
    {/each}
  </span>
</span>
