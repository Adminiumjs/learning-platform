/**
 * The words at run time: `t(key, params)` with `{name}` holes, the language and
 * its direction. English only until T17; a language the app has no words for
 * reads English, and a key is never shown. Right-to-left is set from the
 * language (Arabic, Hebrew, Persian, Urdu) so every screen is built for both
 * directions from the first slice.
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";

import { useLanguage } from "./locale.ts";
import { EN, MESSAGES, type MessageKey } from "./messages.ts";

export type Params = Record<string, string | number>;
export type T = (key: MessageKey, params?: Params) => string;

const RTL = new Set(["ar", "he", "fa", "ur"]);
export const dirFor = (tag: string): "ltr" | "rtl" => (RTL.has(tag.split("-")[0]!.toLowerCase()) ? "rtl" : "ltr");

export function fill(raw: string, params?: Params): string {
  if (params === undefined) return raw;
  return raw.replace(/\{(\w+)\}/g, (hole, name: string) => (name in params ? String(params[name]) : hole));
}

export function translator(locale: string): T {
  const words = MESSAGES[locale] ?? {};
  return (key, params) => fill(words[key] ?? EN[key], params);
}

interface I18n {
  t: T;
  locale: string;
  dir: "ltr" | "rtl";
}

const Ctx = createContext<I18n>({ t: translator("en-US"), locale: "en-US", dir: "ltr" });

export function I18nProvider({ locale = "en-US", dir, children }: { locale?: string; dir?: "ltr" | "rtl"; children: ReactNode }) {
  const value = useMemo<I18n>(() => ({ t: translator(locale), locale, dir: dir ?? dirFor(locale) }), [locale, dir]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = (): I18n => useContext(Ctx);

/** The page's words in the language the page speaks now (`locale.ts`): the root of each side. */
export function LanguageRoot({ children }: { children: ReactNode }) {
  const language = useLanguage();
  return <I18nProvider locale={language}>{children}</I18nProvider>;
}
