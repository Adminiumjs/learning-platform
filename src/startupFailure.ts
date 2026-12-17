/**
 * A start that failed, drawn in place of the app with plain DOM (React may be
 * what failed): what happened in words, and the code beside it for whoever
 * helps.
 */
import { translator } from "./i18n/index.tsx";
import type { MessageKey } from "./i18n/messages.ts";

export function showStartupFailure(mount: HTMLElement, what: MessageKey | { text: string }, code: string | null, locale = "en-US"): void {
  const t = translator(locale);
  mount.replaceChildren();
  const root = document.createElement("div");
  root.className = "lp";
  root.lang = locale;
  const main = document.createElement("main");
  main.className = "shell-main";
  const box = document.createElement("div");
  box.className = "narrow";
  const h = document.createElement("h1");
  h.className = "h1";
  h.textContent = t("startup.title");
  const p = document.createElement("p");
  p.className = "sub";
  p.textContent = typeof what === "string" ? t(what) : what.text;
  box.append(h, p);
  if (code !== null) {
    const c = document.createElement("p");
    c.className = "tiny m";
    c.textContent = code;
    box.append(c);
  }
  main.append(box);
  root.append(main);
  mount.append(root);
}
