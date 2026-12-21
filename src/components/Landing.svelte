<script lang="ts">
  import LayoutGrid from "@lucide/svelte/icons/layout-grid";
  import ShoppingBasket from "@lucide/svelte/icons/shopping-basket";
  import MessageCircleQuestion from "@lucide/svelte/icons/message-circle-question";
  import BellRing from "@lucide/svelte/icons/bell-ring";
  import { t, type Key, type Locale } from "../lib/i18n";
  import { formatMoney } from "../../shared/core";
  import { reveal } from "../lib/reveal";
  import type { AppConfig } from "../lib/api";
  import BrandMark from "./BrandMark.svelte";
  import LanguagePicker from "./LanguagePicker.svelte";
  import LandingBoard from "./LandingBoard.svelte";
  import LandingProof from "./LandingProof.svelte";
  import ChannelMark from "./ChannelMark.svelte";

  let { locale, config, onstart, onlogin, onlocale }: {
    locale: Locale; config: AppConfig | null;
    onstart: () => void; onlogin: () => void; onlocale: (value: string) => void;
  } = $props();

  const steps = [
    { icon: LayoutGrid, title: "step1", text: "step1t" },
    { icon: ShoppingBasket, title: "step2", text: "step2t" },
    { icon: MessageCircleQuestion, title: "step3", text: "step3t" },
    { icon: BellRing, title: "step4", text: "step4t" },
  ] as const;
  const planText: Record<string, Key> = { free: "planFree", essencial: "planEssencial", loja: "planLoja" };
  const languages = [
    { value: "pt-BR", code: "PT", name: "Português" },
    { value: "en", code: "EN", name: "English" },
    { value: "es", code: "ES", name: "Español" },
  ];
</script>

<div class="landing">
  <header class="site-bar">
    <a class="brand" href="#topo" aria-label="Bivon"><BrandMark size={30} /> Bivon</a>
    <nav class="site-links" aria-label="Bivon">
      <a href="#canais">{t(locale, "navChannels")}</a>
      <a href="#prova">{t(locale, "navProof")}</a>
      <a href="#etapas">{t(locale, "navSteps")}</a>
      <a href="#planos">{t(locale, "navPlans")}</a>
    </nav>
    <div class="site-end">
      <LanguagePicker label={t(locale, "language")} value={locale} onchange={onlocale} options={languages} />
      <button type="button" class="btn ghost" onclick={onlogin}>{t(locale, "haveAccount")}</button>
    </div>
  </header>

  <main id="topo">
    <section class="hero">
      <div class="hero-copy" use:reveal>
        <h1>{t(locale, "tagline")}</h1>
        <p class="hero-lead">{t(locale, "heroLead")}</p>
        <button type="button" class="btn primary big" onclick={onstart}>{t(locale, "startStore")}</button>
      </div>
      <div class="hero-board" use:reveal><LandingBoard {locale} /></div>
    </section>

    <section class="channels-sec" id="canais">
      <div class="wrap channels-grid">
        <div class="channels-copy" use:reveal>
          <h2>{t(locale, "inboxProofTitle")}</h2>
          <p>{t(locale, "inboxProofLead")}</p>
          <ul class="channel-facts">
            <li><ChannelMark channel="whatsapp" /><span>{t(locale, "chFactWa")}</span></li>
            <li><ChannelMark channel="telegram" /><span>{t(locale, "chFactTg")}</span></li>
          </ul>
        </div>
        <figure class="channels-shot" use:reveal>
          <img src="/inbox-proof.png" width="1100" height="640" loading="lazy" alt={t(locale, "inboxProofAlt")} />
          <figcaption class="mono">{t(locale, "inboxProofNote")}</figcaption>
        </figure>
      </div>
    </section>

    <section class="proof on-dark" id="prova">
      <div class="wrap">
        <div class="proof-copy" use:reveal>
          <h2>{t(locale, "proofTitle")}</h2>
          <p>{t(locale, "proofLead")}</p>
        </div>
        <LandingProof {locale} />
      </div>
    </section>

    <section class="steps-sec" id="etapas">
      <div class="wrap">
        <h2 use:reveal>{t(locale, "stepsTitle")}</h2>
        <ol class="steps-row">
          {#each steps as step, i (step.title)}
            <li use:reveal>
              <span class="step-no mono">0{i + 1}</span>
              <step.icon size={26} aria-hidden="true" />
              <h3>{t(locale, step.title)}</h3>
              <p>{t(locale, step.text)}</p>
            </li>
          {/each}
        </ol>
      </div>
    </section>

    <section class="plans-sec" id="planos">
      <div class="wrap">
        <h2 use:reveal>{t(locale, "plansTitle")}</h2>
        <ul class="plan-rows">
          {#each config?.plans ?? [] as plan (plan.id)}
            <li use:reveal>
              <h3 class="plan-name">{plan.id}</h3>
              <p class="plan-price money">
                {plan.priceCents === 0 ? t(locale, "free") : formatMoney(plan.priceCents, locale)}
                {#if plan.priceCents > 0}<small>{t(locale, "perMonth")}</small>{/if}
              </p>
              <p class="plan-desc">{t(locale, planText[plan.id] ?? "planFree")}</p>
              <p class="plan-limit mono">{plan.storeLimit} {t(locale, "storeLimit")}</p>
              <button type="button" class="link-btn" onclick={onstart}>{t(locale, "choosePlan")}</button>
            </li>
          {/each}
        </ul>
      </div>
    </section>
  </main>

  <footer class="foot-band">
    <div class="wrap foot-in">
      <span class="brand"><BrandMark size={30} /> Bivon</span>
      <p>{t(locale, "footerNote")}</p>
    </div>
  </footer>
</div>
