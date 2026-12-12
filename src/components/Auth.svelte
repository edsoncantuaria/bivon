<script lang="ts">
  import { api, ApiError, json, type User } from "../lib/api";
  import { errorText, t, type Locale } from "../lib/i18n";
  let { locale, initialMode, resetToken, onauth, onback }: {
    locale: Locale; initialMode: string; resetToken: string;
    onauth: (user: User) => void; onback: () => void;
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
  <form class="auth-card" onsubmit={submit}>
    <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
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
      <button type="button" class="link-btn" onclick={onback}>{t(locale, "back")}</button>
    </div>
  </form>
</main>
