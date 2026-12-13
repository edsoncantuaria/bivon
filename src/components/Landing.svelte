<script lang="ts">
  import { t, type Key, type Locale } from "../lib/i18n";
  import { formatMoney } from "../../shared/core";
  import type { AppConfig } from "../lib/api";
  let { locale, config, onstart, onlogin }: {
    locale: Locale; config: AppConfig | null;
    onstart: () => void; onlogin: () => void;
  } = $props();

  function reveal(node: HTMLElement) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!("IntersectionObserver" in window) || reduce.matches) {
      node.classList.add("lit");
      return {};
    }
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) node.classList.toggle("lit", entry.isIntersecting);
    }, { threshold: 0.3 });
    io.observe(node);
    return { destroy: () => io.disconnect() };
  }

  const menu = [
    { label: "menuCatalog", hint: "menuCatalogHint", href: "#nos" },
    { label: "menuOrder", hint: "menuOrderHint", href: "#ficha" },
    { label: "menuHelp", hint: "menuHelpHint", href: "#node-suporte" },
    { label: "menuHuman", hint: "menuHumanHint", href: "#node-humano" },
  ] as const;
  const nodes = [
    { id: "node-catalogo", title: "nodeCatalog", text: "nodeCatalogText" },
    { id: "node-carrinho", title: "nodeCart", text: "nodeCartText" },
    { id: "node-suporte", title: "nodeSupport", text: "nodeSupportText" },
    { id: "node-humano", title: "nodeHuman", text: "nodeHumanText" },
  ] as const;
  const planText: Record<string, "planFree" | "planEssencial" | "planLoja"> = {
    free: "planFree", essencial: "planEssencial", loja: "planLoja",
  };
  const ICONS: Record<string, string> = { recebido: "●", saiu: "➤" };
  let demoLift = $state(false);
  const demoStatus = $derived(demoLift ? "saiu" : "recebido");
</script>

<main class="landing">
  <div class="landing-fio" aria-hidden="true"></div>

  <section class="landing-hero">
    <div class="hero-inner">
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
    </div>
    <div class="hero-ficha" id="ficha" use:reveal>
      <span class="knot hero-knot" class:on={demoLift} aria-hidden="true"><span class="knot-core"></span></span>
      <article class="ticket-paper" class:destacada={demoLift} aria-label={t(locale, "ticket")}>
        <header class="paper-head">
          <strong>{t(locale, "ticket")}</strong>
          <span class="status-badge st-{demoStatus}">
            <span aria-hidden="true">{ICONS[demoStatus]}</span> {t(locale, `status_${demoStatus}` as Key)}
          </span>
        </header>
        <ul class="paper-items">
          <li><span>{t(locale, "demoItem")}</span><span class="money">{formatMoney(1800, locale)}</span></li>
          <li><span>{t(locale, "demoItem2")}</span><span class="money">{formatMoney(1400, locale)}</span></li>
        </ul>
        <p class="paper-where">{t(locale, "demoWhere")}</p>
        <p class="paper-total">
          <span>{t(locale, "total")}</span><span class="money">{formatMoney(3200, locale)}</span>
        </p>
        <button type="button" class="btn primary big" aria-pressed={demoLift}
          onclick={() => (demoLift = !demoLift)}>
          {demoLift ? t(locale, "demoReset") : t(locale, "demoConfirm")}
        </button>
      </article>
      <p class="demo-note">{t(locale, "demoNote")}</p>
    </div>
  </section>

  <nav class="landing-menu" aria-label={t(locale, "menuNav")}>
    {#each menu as item (item.href)}
      <a class="menu-node" href={item.href} use:reveal>
        <span class="knot" aria-hidden="true"><span class="knot-core"></span></span>
        <span class="menu-label">{t(locale, item.label)}</span>
        <small class="menu-hint">{t(locale, item.hint)}</small>
      </a>
    {/each}
  </nav>

  <section class="landing-nodes" id="nos">
    {#each nodes as node, i (node.title)}
      <article class="node-card" class:flip={i % 2 === 1} id={node.id} use:reveal>
        <span class="node-dot knot" aria-hidden="true"><span class="knot-core"></span></span>
        <h2>{t(locale, node.title)}</h2>
        <p>{t(locale, node.text)}</p>
      </article>
    {/each}
  </section>

  <section class="landing-how" id="como">
    <span class="knot sec-knot" aria-hidden="true" use:reveal><span class="knot-core"></span></span>
    <h2>{t(locale, "howTitle")}</h2>
    <ol class="how-steps">
      <li><span>1</span>{t(locale, "how1")}</li>
      <li><span>2</span>{t(locale, "how2")}</li>
      <li><span>3</span>{t(locale, "how3")}</li>
    </ol>
  </section>

  <section class="landing-plans" id="planos">
    <span class="knot sec-knot" aria-hidden="true" use:reveal><span class="knot-core"></span></span>
    <div class="plans-paper" use:reveal>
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
    </div>
  </section>
</main>
