import type { Locale } from "../../shared/core";
import { pt } from "./i18n-pt";
import { en } from "./i18n-en";
import { es } from "./i18n-es";
export type { Locale };
export type Key = keyof typeof pt;
const DICTS: Record<Locale, Record<Key, string>> = { "pt-BR": pt, en, es };
export function t(locale: Locale, key: Key): string {
  return DICTS[locale][key] ?? pt[key] ?? key;
}
export function errorText(locale: Locale, code: string): string {
  const key = `err_${code}` as Key;
  return DICTS[locale][key] ?? t(locale, "err_generic");
}
