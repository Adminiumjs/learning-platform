/**
 * The demo card's bridge (`adminium:demo:*`, protocol 1, the kit's `demo-types`): the website's card says what to
 * show, this page shows it in the world (`world.ts`) and says what it shows. It answers only its parent window, on
 * this page's own origin, never `*`.
 *
 * DEMO ONLY: started by the demo build alone (`main.tsx`, under `/demo/learning-platform/app/`).
 */
import { DEMO_MESSAGE_PREFIX, isDemoMessage, type DemoMessage } from "@adminiumjs/app-kit/demo";

import { browserLanguages, languageStore, matchLanguage, pickLanguage, setLanguage } from "../i18n/locale.ts";
import { app, go, refresh } from "../state/app.ts";
import { demoPort, START, tonightsClass, unit4, WEEK, type DemoState, type Shape } from "./world.ts";

const APP_KEY = "learning-platform";
let state: DemoState = { ...START };

function post(message: DemoMessage): void {
  if (window.parent === window) return;
  window.parent.postMessage(message, window.location.origin);
}

/** The card's screen for the page's view. */
function currentScreen(): string {
  const v = app.get().view;
  return v === "live" ? "live" : v === "quiz" ? "quiz" : v === "students" || v === "student" ? "students" : "today";
}

/** The world's clock as the card prints it, in the page's language and the school's zone ("Tue 13 Oct, 09:20"). */
function clockLabel(): string {
  const port = app.get().port;
  if (port === null) return "";
  const zone = app.get().school?.zone ?? "Europe/Lisbon";
  return new Intl.DateTimeFormat(languageStore.get().language, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: zone }).format(port.now());
}

let queued = false;
let lastSent = "";
function reportState(): void {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    const message = {
      type: `${DEMO_MESSAGE_PREFIX}state`,
      dv: 1,
      screen: currentScreen(),
      persona: state.persona,
      mode: state.shape,
      online: true,
      toggles: {},
      locale: languageStore.get().language,
      theme: app.get().theme,
      clockLabel: clockLabel(),
      overlay: document.querySelector('[role="dialog"], [role="alertdialog"]') !== null,
    } as unknown as DemoMessage;
    const text = JSON.stringify(message);
    if (text === lastSent) return;
    lastSent = text;
    post(message);
  });
}

/** Put the world in this state: a new port on it, the page's rows read again. */
async function apply(next: DemoState): Promise<void> {
  state = next;
  app.set({ port: demoPort(state), catalogue: null });
  await refresh();
}

async function goScreen(screen: string): Promise<void> {
  switch (screen) {
    case "live": {
      const t = tonightsClass();
      // Tonight, five minutes into the class: the page a student keeps beside the meeting.
      if (state.shift !== t.shift || state.persona !== "learner" || state.shape !== "academy") await apply({ ...state, shift: t.shift, persona: "learner", shape: "academy" });
      go("live", t.sessionId);
      break;
    }
    case "quiz":
      if (state.persona !== "learner" || state.shape !== "academy") await apply({ ...state, persona: "learner", shape: "academy" });
      go("quiz", unit4());
      break;
    case "students":
      if (state.persona !== "guardian") await apply({ ...state, persona: "guardian", shape: "school" });
      go("students");
      break;
    default:
      go("day");
  }
}

/** "Hand in the Unit 4 quiz": Aylin's answers, saved and handed in through the same port the screen uses. */
async function handIn(): Promise<void> {
  if (state.persona !== "learner" || state.shape !== "academy") await apply({ ...state, persona: "learner", shape: "academy" });
  const port = app.get().port!;
  const { AYLIN_UNIT4 } = await import("./key.ts");
  const started = await port.startAttempt(unit4());
  if ("attempt" in started) {
    for (const [n, value] of Object.entries(AYLIN_UNIT4)) await port.saveAnswer(started.attempt.id, Number(n), value);
    await port.handInAttempt(started.attempt.id);
  }
  // The attempt is this port's (a new one would start from the sample again): the quiz screen is opened afresh, so it
  // reads the scored attempt.
  go("day");
  await new Promise((r) => setTimeout(r, 0));
  go("quiz", unit4());
}

export async function applyDemoMessage(message: DemoMessage): Promise<void> {
  switch (message.type) {
    case "adminium:demo:init":
    case "adminium:demo:set": {
      if (message.theme !== undefined) app.set({ theme: message.theme });
      if (message.locale !== undefined) setLanguage(pickLanguage(matchLanguage(message.locale), ...browserLanguages()));
      const shape = message.mode === "creator" || message.mode === "academy" || message.mode === "school" ? (message.mode as Shape) : state.shape;
      const persona = message.persona === "guardian" || message.persona === "learner" ? message.persona : state.persona;
      if (shape !== state.shape || persona !== state.persona) {
        await apply({ ...state, shape: persona === "guardian" ? "school" : shape, persona });
        if (message.type === "adminium:demo:set") go(persona === "guardian" ? "students" : "day");
      }
      if (message.type === "adminium:demo:init" && message.screen !== undefined) await goScreen(message.screen);
      break;
    }
    case "adminium:demo:go":
      await goScreen(message.screen);
      break;
    case "adminium:demo:do":
      if (message.shortcut === "hand-in") await handIn();
      break;
    case "adminium:demo:clock":
      if (message.advance === "week") await apply({ ...state, shift: state.shift + WEEK });
      break;
    case "adminium:demo:reset":
      await apply({ ...START });
      go("day");
      break;
    default:
      break;
  }
  reportState();
}

export function attachDemoBridge(): void {
  window.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== window.parent || event.origin !== window.location.origin || !isDemoMessage(event.data)) return;
    void applyDemoMessage(event.data);
  });
  app.subscribe(reportState);
  languageStore.subscribe(reportState);
  new MutationObserver(reportState).observe(document.body, { childList: true, subtree: true });
  post({ type: `${DEMO_MESSAGE_PREFIX}hello`, dv: 1, appKey: APP_KEY } as DemoMessage);
}

/** The world the demo opens on (Aylin, academy, the sample's morning). */
export const startPort = () => demoPort(state);
