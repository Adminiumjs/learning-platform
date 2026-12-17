/**
 * DEV ONLY (never built: `vite.config.ts` builds `index.html` alone). One comp
 * board drawn from the real components, chosen by the address:
 * `gallery.html?b=<board>&theme=dark&dir=rtl`, at the width the viewport has.
 * The fidelity check screenshots each beside its board
 * (`workplan/92-t14/0-base.md`).
 */
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import "../styles/classroom.css";

import { offered } from "../app/screens.ts";
import type { MenuShape } from "../app/menus.ts";
import { Shell } from "../components/Shell.tsx";
import { CantReach, Locked, NotFound, NothingYet, WaitingGrade } from "../components/States.tsx";
import { catalogueOf } from "../data/catalogue.ts";
import { sampleCatalogueRows, sampleExtras, sampleSource, sampleRows } from "../data/sampleSource.ts";
import { schoolOf } from "../data/schoolRow.ts";
import { I18nProvider, translator } from "../i18n/index.tsx";
import Compare from "../screens/customer/catalogue/Compare.tsx";
import CoursePage from "../screens/customer/catalogue/CoursePage.tsx";
import Courses from "../screens/customer/catalogue/Courses.tsx";
import Programmes from "../screens/customer/catalogue/Programmes.tsx";
import Saved from "../screens/customer/catalogue/Saved.tsx";
import SignIn from "../screens/customer/SignIn.tsx";
import type { Step } from "../screens/customer/signInFlow.ts";

const q = new URLSearchParams(location.search);
const board = q.get("b") ?? "index";
const theme = q.get("theme") === "dark" ? "dark" : "light";
const dir = q.get("dir") === "rtl" ? "rtl" : "ltr";
const school = schoolOf(sampleRows()["settings"]?.[0] ?? {});
const t = translator("en-US");
const nop = () => undefined;

// The catalogue as the sample holds it, and Aylin's rows (S2b, S17).
const rows = sampleRows();
const cat = catalogueOf(sampleCatalogueRows(rows), sampleExtras(rows));
const aylin = sampleSource({ as: "aylin.demir@example.com" });
const [holdings, saved, applications] = await Promise.all([aylin.holdings(), aylin.saved(), aylin.applications()]);
const byTitle = (title: string) => {
  const c = cat.courses.find((x) => x.title === title);
  if (c === undefined) throw new Error(`no course "${title}" in the sample`);
  return c;
};
const emails = byTitle("Business English Emails");
const meetings = byTitle("Meetings in English");
const cafe = byTitle("Café Portuguese");
const outlineOf = async (id: string) => ({ status: "ready" as const, value: await aylin.outline(id) });
const [emailsOutline, meetingsOutline] = await Promise.all([outlineOf(emails.id), outlineOf(meetings.id)]);
const today = new Date().toISOString().slice(0, 10);
const course = (c: typeof emails, outline: typeof emailsOutline, signedIn: boolean, picked: number) => (
  <CoursePage cat={cat} school={school} course={c} signedIn={signedIn} holding={undefined} saved={false} outline={outline} onSave={nop} onCompare={nop} onChoose={nop} picked={picked} />
);

const frame = (shape: MenuShape, who: string | null, active: string | null, body: ReactNode, menuOpen = false) => (
  <div className="lp" data-theme={theme} dir={dir} lang="en" data-signed-in={who !== null}>
    <Shell school={school} shape={shape} active={active} who={who} email={who === null ? null : "aylin.demir@example.com"} isOffered={(v) => offered(v, "sample")} go={nop} onSignIn={nop} onSignOutEverywhere={nop} allItems menuOpen={menuOpen}>
      {body}
    </Shell>
  </div>
);

const shellNote = (shape: string) => (
  <>
    <p className="sub">The {shape}'s menu. Account is the avatar, top right, on every shape.</p>
    <div style={{ height: 360 }} />
  </>
);

const signIn = (step: Step) =>
  frame(
    "visitor",
    null,
    null,
    <SignIn port={sampleSource()} school={school} link={null} onLinkTaken={nop} onSignedIn={nop} onBack={nop} start={{ step, email: "aylin.demir@example.com", code: "482 917" }} />,
  );

const states = (
  <div className="col" style={{ gap: 28 }}>
    <Locked title="Unit 5 · Meetings" when="Thu 15 Oct, 19:00" />
    <div className="row">
      <b className="grow">A complaint e-mail</b>
      <WaitingGrade />
    </div>
    <CantReach school={school.name} kept onRetry={nop} />
    <NothingYet title={t("state.nothingCourses")} text={t("state.nothingCoursesSub")} />
    <NotFound onCourses={nop} />
  </div>
);

const BOARDS: Record<string, () => ReactNode> = {
  "shell-visitor": () => frame("visitor", null, "courses", shellNote("visitor")),
  "shell-creator": () => frame("creator", "Aylin Demir", "learn", shellNote("creator")),
  "shell-academy": () => frame("academy", "Aylin Demir", "today", shellNote("academy")),
  "shell-school": () => frame("school", "Leo Santos", "today", shellNote("school")),
  "shell-guardian": () => frame("guardian", "Carla Santos", "students", shellNote("guardian")),
  "shell-menu": () => frame("academy", "Aylin Demir", "today", <div style={{ height: 420 }} />, true),
  "s6-email": () => signIn("email"),
  "s6-code": () => signIn("code"),
  "s6-age": () => signIn("age"),
  "s6-refused": () => signIn("refused"),
  "f-states": () => frame("academy", "Aylin Demir", null, states),
  s1: () => frame("visitor", null, "courses", <Courses cat={cat} school={school} held={new Set()} query="" onQuery={nop} onOpen={nop} />),
  "s1-panel": () => frame("visitor", null, "courses", <Courses cat={cat} school={school} held={new Set()} query="" onQuery={nop} onOpen={nop} panelOpen />),
  "s1-aylin": () =>
    frame("creator", "Aylin Demir", "courses", <Courses cat={cat} school={school} held={new Set(holdings.map((h) => h.courseId))} query="" onQuery={nop} onOpen={nop} onSaved={nop} savedCount={saved.length} />),
  s2: () => frame("visitor", null, "courses", course(emails, emailsOutline, false, 2)),
  s2b: () => frame("creator", "Aylin Demir", "courses", course(meetings, meetingsOutline, true, 0)),
  "s2-held": () =>
    frame(
      "creator",
      "Aylin Demir",
      "courses",
      <CoursePage cat={cat} school={school} course={emails} signedIn holding={holdings.find((h) => h.courseId === emails.id)} saved outline={emailsOutline} onSave={nop} onCompare={nop} />,
    ),
  "s2-connected": () => frame("visitor", null, "courses", <CoursePage cat={cat} school={school} course={emails} signedIn={false} holding={undefined} saved={false} outline={{ status: "waiting", waits: ["LA24"] }} onSave={nop} onCompare={nop} />),
  s2c: () => frame("visitor", null, "courses", <CoursePage cat={cat} school={school} course={cafe} signedIn={false} holding={undefined} saved={false} outline={{ status: "ready", value: [] }} onSave={nop} onCompare={nop} onStart={nop} />),
  s3: () => frame("visitor", null, "programmes", <Programmes cat={cat} school={school} today={today} signedIn={false} applications={[]} onApply={nop} onOpenCourse={nop} />),
  "s3-aylin": () => frame("creator", "Aylin Demir", null, <Programmes cat={cat} school={school} today={today} signedIn applications={applications} onApply={nop} onOpenCourse={nop} />),
  s17: () => frame("creator", "Aylin Demir", "learn", <Saved cat={cat} saved={saved} today={today} onOpen={nop} onRemove={nop} onCourses={nop} />),
  "s17-empty": () => frame("creator", "Aylin Demir", "learn", <Saved cat={cat} saved={[]} today={today} onOpen={nop} onRemove={nop} onCourses={nop} />),
  s18: () => frame("visitor", null, "courses", <Compare cat={cat} school={school} course={emails} onBack={nop} />),
};

const index = (
  <ul style={{ font: "14px system-ui", padding: 24, lineHeight: 2 }}>
    {Object.keys(BOARDS).map((b) => (
      <li key={b}>
        <a href={`?b=${b}`}>{b}</a> · <a href={`?b=${b}&theme=dark`}>dark</a> · <a href={`?b=${b}&dir=rtl`}>rtl</a>
      </li>
    ))}
  </ul>
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider dir={dir}>{BOARDS[board]?.() ?? index}</I18nProvider>
  </StrictMode>,
);
