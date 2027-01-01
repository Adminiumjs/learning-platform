/** On a device several people use: who signs in clears who was there before, and a page looked at again asks who it is. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { SAMPLE_CODE, sampleSource } from "../data/sampleSource.ts";
import { I18nProvider } from "../i18n/index.tsx";
import { app, refresh } from "../state/app.ts";
import { CustomerApp } from "./CustomerApp.tsx";

/** The sign-in page's props as the app hands them over, and the effects it starts once it is on screen. */
const seen = vi.hoisted(() => ({ signIn: null as { onOpened?: () => void } | null, effects: [] as (() => unknown)[] }));
vi.mock("../screens/customer/SignIn.tsx", () => ({ default: (props: { onOpened?: () => void }) => ((seen.signIn = props), null) }));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), useEffect: (run: () => unknown) => void seen.effects.push(run) }));

const enter = async (port: ReturnType<typeof sampleSource>, email: string) => {
  await port.requestLink(email, "en-US");
  await port.verifyCode(email, SAMPLE_CODE);
};
const draw = () => renderToStaticMarkup(<I18nProvider dir="ltr">{<CustomerApp />}</I18nProvider>);

beforeEach(async () => {
  const port = sampleSource();
  await enter(port, "aylin.demir@example.com");
  app.set({ port, link: null, view: "home", rest: null });
  await refresh();
  seen.signIn = null;
  seen.effects.length = 0;
});
afterEach(() => vi.unstubAllGlobals());

it("the moment a link or a code opens, nothing of the former person is left", () => {
  expect(app.get().me).not.toBeNull();
  expect(app.get().mine).not.toBeNull();
  app.set({ view: "signin" });
  draw();
  seen.signIn!.onOpened?.();
  expect([app.get().me, app.get().mine]).toEqual([null, null]);
});

it("a tab looked at again asks who is signed in, and shows the other person", async () => {
  const listeners = new Map<string, () => void>();
  vi.stubGlobal("document", { visibilityState: "visible", addEventListener: (name: string, run: () => void) => void listeners.set(name, run), removeEventListener: (name: string) => void listeners.delete(name) });
  draw();
  const undo = seen.effects.map((run) => run());
  const before = app.get().me!.id;
  await enter(app.get().port as ReturnType<typeof sampleSource>, "leo.santos@example.com");
  listeners.get("visibilitychange")!();
  await vi.waitFor(() => expect(app.get().me?.id).not.toBe(before));
  await vi.waitFor(() => expect(app.get().me).not.toBeNull());
  for (const off of undo) if (typeof off === "function") off();
  expect(listeners.size).toBe(0);
});
