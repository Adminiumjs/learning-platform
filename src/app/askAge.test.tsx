/** A device kept signed in passes the sign-in page by, and with it the question it ends on (D15): the app asks there. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";

import { SAMPLE_CODE, sampleSource } from "../data/sampleSource.ts";
import { I18nProvider } from "../i18n/index.tsx";
import { app, refresh } from "../state/app.ts";
import type { CustomerView } from "../surface-nav.ts";
import { CustomerApp } from "./CustomerApp.tsx";

const page = (view: CustomerView, rest: string | null = null): string => {
  app.set({ view, rest });
  return renderToStaticMarkup(<I18nProvider dir="ltr">{<CustomerApp />}</I18nProvider>);
};
const ASKED = "One question first";

describe("somebody who comes back signed in", () => {
  beforeEach(async () => {
    const port = sampleSource();
    await port.requestLink("aylin.demir@example.com", "en-US");
    expect(await port.verifyCode("aylin.demir@example.com", SAMPLE_CODE)).toEqual({ ok: true });
    app.set({ port, link: null });
    await refresh();
    expect(app.get().me).not.toBeNull();
  });
  const never = (more: object = {}) => app.set({ me: { ...app.get().me!, ageConfirmed: false, minor: false, ...more } });

  it("and never said their age is asked on every page, and nothing of theirs is drawn", () => {
    never();
    for (const view of ["home", "day", "learning", "account", "messages", "grades", "money", "signin"] as const) {
      const out = page(view);
      expect(out, view).toContain(ASKED);
      expect(out, view).not.toContain(app.get().me!.name);
      expect(out, view).toContain('data-signed-in="false"');
    }
  });
  it("reads the legal pages and withdraws or cancels without an answer, as everybody may", () => {
    never();
    for (const view of ["legal", "help", "withdraw", "cancel"] as const) expect(page(view, view === "legal" ? "privacy" : null), view).not.toContain(ASKED);
  });
  it("and has answered, or is a minor, whose age is the office's, goes straight on", () => {
    expect(page("day")).not.toContain(ASKED);
    never({ minor: true });
    expect(page("day")).not.toContain(ASKED);
  });
  it("by another link sees that link opened first", () => {
    never();
    app.set({ link: "token" });
    expect(page("signin")).not.toContain(ASKED);
  });
});

describe("a page of somebody's own, opened signed out", () => {
  it("asks them to sign in there, and shows it once they have", async () => {
    app.set({ port: sampleSource(), link: null, me: null, mine: null });
    await refresh();
    app.set({ me: null, mine: null });
    for (const view of ["account", "money", "messages", "grades", "day", "learning", "students"] as const) {
      const out = page(view);
      expect(out, view).toContain('type="email"');
      expect(out, view).not.toContain("This page isn");
    }
    expect(page("home")).not.toContain('type="email"');
    const port = sampleSource();
    await port.requestLink("aylin.demir@example.com", "en-US");
    await port.verifyCode("aylin.demir@example.com", SAMPLE_CODE);
    app.set({ port });
    await refresh();
    expect(page("money")).not.toContain('type="email"');
  });
});
