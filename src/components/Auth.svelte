<script lang="ts">
  import { api, ApiError, json, type User } from "../lib/api";
  import { errorText, t, type Locale } from "../lib/i18n";
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import BrandMark from "./BrandMark.svelte";
  import StageFocus from "./StageFocus.svelte";
  import LanguagePicker from "./LanguagePicker.svelte";
  let { locale, initialMode, resetToken, onauth, onback, onlocale }: {
    locale: Locale; initialMode: string; resetToken: string;
    onauth: (user: User) => void; onback: () => void; onlocale: (value: string) => void;
  } = $props();
  // svelte-ignore state_referenced_locally
  let mode = $state(resetToken ? "reset" : initialMode);
  let name = $state("");
  let email = $state("");
  let password = $state("");
  let error = $state("");
  let notice = $state("");
  let busy = $state(false);

  async function submit(event: Event) {
    event.preventDefault();
    error = ""; notice = ""; busy = true;
    try {
      if (mode === "register") {
        const data = await api<{ user: User }>("/api/auth/register", json({ name, email, password }));
        onauth(data.user);
      } else if (mode === "login") {
        const data = await api<{ user: User }>("/api/auth/login", json({ email, password }));
        onauth(data.user);
      } else if (mode === "forgot") {
        await api("/api/auth/forgot", json({ email }));
        notice = t(locale, "sendReset");
        mode = "login";
      } else if (mode === "reset") {
        await api("/api/auth/reset", json({ token: resetToken, password }));
        notice = t(locale, "savePassword");
        mode = "login";
      }
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    } finally {
      busy = false;
    }
  }
  const title = $derived(
    mode === "register" ? t(locale, "register")
    : mode === "forgot" ? t(locale, "forgotTitle")
    : mode === "reset" ? t(locale, "resetTitle")
    : t(locale, "login"));
</script>

<main class="auth-wrap">
  <aside class="auth-side on-dark">
    <span class="brand"><BrandMark size={30} bare /> Bivon</span>
    <div class="auth-board" aria-hidden="true">
      <strong>{t(locale, "authSide")}</strong>
      <div><span class="auth-order"><strong>{t(locale, "boardName1")}</strong><span class="mono">#0412 · {t(locale, "proofItem1")}</span></span><StageFocus {locale} status="saiu" size="sm" /></div>
      <div><span class="auth-order"><strong>{t(locale, "boardName2")}</strong><span class="mono">#0413 · {t(locale, "proofItem2")}</span></span><StageFocus {locale} status="preparando" size="sm" /></div>
      <small class="mono">{t(locale, "authSideNote")}</small>
    </div>
  </aside>
  <div class="auth-main">
    <div class="auth-top">
      <button type="button" class="link-btn" onclick={onback}><ArrowLeft size={16} aria-hidden="true" />{t(locale, "back")}</button>
      <LanguagePicker label={t(locale, "language")} value={locale} onchange={onlocale} options={[
        { value: "pt-BR", code: "PT", name: "Português" },
        { value: "en", code: "EN", name: "English" },
        { value: "es", code: "ES", name: "Español" },
      ]} />
    </div>
    <form class="auth-card" onsubmit={submit}>
      <h1>{title}</h1>
      {#if error}<p class="form-error" role="alert">{error}</p>{/if}
      {#if notice}<p class="form-notice" role="status">{notice}</p>{/if}
      {#if mode === "register"}
        <label class="field"><span>{t(locale, "myName")}</span>
          <input bind:value={name} autocomplete="name" required minlength="2" /></label>
      {/if}
      {#if mode !== "reset"}
        <label class="field"><span>{t(locale, "myEmail")}</span>
          <input bind:value={email} type="email" autocomplete="email" required /></label>
      {/if}
      {#if mode !== "forgot"}
        <label class="field"><span>{mode === "reset" ? t(locale, "newPassword") : t(locale, "myPassword")}</span>
          <input bind:value={password} type="password" required minlength="8"
            autocomplete={mode === "login" ? "current-password" : "new-password"} /></label>
      {/if}
      <button type="submit" class="btn primary big" disabled={busy}>
        {mode === "register" ? t(locale, "register")
          : mode === "forgot" ? t(locale, "sendReset")
          : mode === "reset" ? t(locale, "savePassword")
          : t(locale, "login")}
      </button>
      <div class="auth-links">
        {#if mode === "login"}
          <button type="button" class="link-btn" onclick={() => (mode = "register")}>{t(locale, "register")}</button>
          <button type="button" class="link-btn" onclick={() => (mode = "forgot")}>{t(locale, "forgot")}</button>
        {:else if mode !== "reset"}
          <button type="button" class="link-btn" onclick={() => (mode = "login")}>{t(locale, "login")}</button>
        {/if}
      </div>
    </form>
  </div>
</main>
