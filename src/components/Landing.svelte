<script lang="ts">
  import { t, type Locale } from "../lib/i18n";
  import { formatMoney } from "../../shared/core";
  import type { AppConfig } from "../lib/api";
  let { locale, config, onstart, onlogin }: {
    locale: Locale; config: AppConfig | null;
    onstart: () => void; onlogin: () => void;
  } = $props();
  const nodes = [
    { title: "nodeCatalog", text: "nodeCatalogText" },
    { title: "nodeCart", text: "nodeCartText" },
    { title: "nodeSupport", text: "nodeSupportText" },
    { title: "nodeHuman", text: "nodeHumanText" },
  ] as const;
  const planText: Record<string, "planFree" | "planEssencial" | "planLoja"> = {
    free: "planFree", essencial: "planEssencial", loja: "planLoja",
  };
</script>

<main class="landing">
  <section class="landing-hero">
    <div class="landing-brand">
      <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="brand-name">Bivon</span>
    </div>
    <h1>{t(locale, "tagline")}</h1>
    <p class="hero-lead">{t(locale, "heroLead")}</p>
    <div class="hero-actions">
      <button type="button" class="btn primary big" onclick={onstart}>{t(locale, "startStore")}</button>
      <button type="button" class="btn ghost-light big" onclick={onlogin}>{t(locale, "haveAccount")}</button>
    </div>
    <div class="thread-scene" aria-hidden="true">
      <div class="scene-fio"></div>
      <div class="scene-node left"><span class="scene-dot"></span><p>/catalogo</p></div>
      <div class="scene-node right"><span class="scene-dot"></span>
        <div class="scene-menu"><span>Catálogo</span><span>Meu pedido</span><span>Ajuda</span><span>Atendente</span></div>
      </div>
      <div class="scene-node left"><span class="scene-dot"></span><p>2× item do catálogo</p></div>
      <div class="scene-node right ticket-mini"><span class="scene-dot"></span>
        <div><strong>Ficha do pedido</strong><small>total · status · aviso no fio</small></div>
      </div>
    </div>
  </section>

  <section class="landing-nodes">
    <div class="nodes-fio" aria-hidden="true"></div>
    {#each nodes as node, i (node.title)}
      <article class="node-card" class:flip={i % 2 === 1}>
        <span class="node-dot" aria-hidden="true"></span>
        <h2>{t(locale, node.title)}</h2>
        <p>{t(locale, node.text)}</p>
      </article>
    {/each}
  </section>

  <section class="landing-how">
    <h2>{t(locale, "howTitle")}</h2>
    <ol class="how-steps">
      <li><span>1</span>{t(locale, "how1")}</li>
      <li><span>2</span>{t(locale, "how2")}</li>
      <li><span>3</span>{t(locale, "how3")}</li>
    </ol>
  </section>

  <section class="landing-plans">
    <h2>{t(locale, "plansTitle")}</h2>
    <div class="plans-row">
      {#each config?.plans ?? [] as plan (plan.id)}
        <article class="plan-card">
          <h3>{plan.id}</h3>
          <p class="plan-price">
            {plan.priceCents === 0 ? t(locale, "free") : formatMoney(plan.priceCents, locale)}
            {#if plan.priceCents > 0}<small>{t(locale, "perMonth")}</small>{/if}
          </p>
          <p>{t(locale, planText[plan.id] ?? "planFree")}</p>
          <p class="muted">{plan.storeLimit} {t(locale, "storeLimit")}</p>
          <button type="button" class="btn primary" onclick={onstart}>{t(locale, "choosePlan")}</button>
        </article>
      {/each}
    </div>
    <p class="landing-foot">{t(locale, "footerNote")}</p>
  </section>
</main>
