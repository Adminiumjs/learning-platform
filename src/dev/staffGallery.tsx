/**
 * DEV ONLY (never built: `vite.config.ts` builds `index.html` alone). The staff comps' boards drawn from the real
 * screens on the Tessera sample, chosen by the address: `gallery-staff.html?b=<board>&theme=dark&dir=rtl`, at the width
 * the viewport has. `GALLERY=gallery-staff.html node scripts/gallery-shots.mjs` screenshots them beside the comps
 * (`workplan/92-t16/`).
 */
import { StrictMode, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import "../styles/classroom.css";
import "../styles/looks.css";

import { StaffApp } from "../app/StaffApp.tsx";
import SetUp from "../screens/staff/SetUp.tsx";
import Admissions, { ConfirmLink } from "../screens/staff/Admissions.tsx";
import Instructors, { loadInstructors, type InstructorsData } from "../screens/staff/Instructors.tsx";
import Notices from "../screens/staff/Notices.tsx";
import Memberships from "../screens/staff/Memberships.tsx";
import Programmes, { loadProgrammes } from "../screens/staff/Programmes.tsx";
import { CourseIO } from "../screens/staff/CourseIO.tsx";
import { loadAffiliates } from "../screens/staff/Affiliates.tsx";
import ReportCards from "../screens/staff/ReportCards.tsx";
import Earnings from "../screens/staff/Earnings.tsx";
import Fees from "../screens/staff/Fees.tsx";
import { liveFees } from "./liveFees.ts";
import Reports from "../screens/staff/Reports.tsx";
import Timetable from "../screens/staff/Timetable.tsx";
import Settings from "../screens/staff/Settings.tsx";
import Certificates from "../screens/staff/Certificates.tsx";
import Gradebook from "../screens/staff/Gradebook.tsx";
import Today from "../screens/staff/Today.tsx";
import Outline from "../screens/staff/Outline.tsx";
import LessonEditor from "../screens/staff/LessonEditor.tsx";
import QuizSettings from "../screens/staff/QuizSettings.tsx";
import LiveClass, { loadLive, type LiveData } from "../screens/staff/LiveClass.tsx";
import Courses, { loadCourses, type CoursesData } from "../screens/staff/Courses.tsx";
import Classes, { loadAll as loadClassesAll } from "../screens/staff/Classes.tsx";
import Attendance, { loadAttendance } from "../screens/staff/Attendance.tsx";
import Grading, { loadGrading } from "../screens/staff/Grading.tsx";
import Discussion, { loadDiscussion } from "../screens/staff/Discussion.tsx";
import Messages, { loadTalk } from "../screens/staff/Messages.tsx";
import { loadPeer, PeerContext, PeerRoster, PeerSettings } from "../screens/staff/Peer.tsx";
import { ClassRecordings, loadRecordings, RecordingAdd } from "../screens/staff/Recordings.tsx";
import { sampleRows } from "../data/sampleSource.ts";
import { ATTENDANCE } from "../data/school-data.js";
import { I18nProvider } from "../i18n/index.tsx";
import { Frame, Page, Picker } from "../staff/Frame.tsx";
import { landingFor } from "../staff/nav.ts";
import { Btn, Card, Chip, Confirm, Kpi, Mono, Note, Small, Table, Tabs, Toast } from "../staff/parts.tsx";
import { sampleStaff, type Persona } from "../staff/sampleStaff.ts";
import { staff } from "../staff/state.ts";
import type { StaffView } from "../surface-nav.ts";

const q = new URLSearchParams(location.search);
const board = q.get("b") ?? "index";
const theme = q.get("theme") === "dark" ? "dark" : "light";
const dir = q.get("dir") === "rtl" ? "rtl" : "ltr";
/** The language the boards speak (`?lang=ar-EG`; T17's eight). */
const lang = q.get("lang") ?? "en-US";
const SCHOOL = "Tessera Languages";
const nop = () => undefined;
const all = () => true;

/** A screen as the person sees it, on the sample. */
function screen(persona: Persona, view: StaffView, rest: string | null = null): ReactNode {
  staff.set({ port: sampleStaff(persona), view, rest, school: SCHOOL, theme, embedded: q.get("embedded") === "1" });
  return <StaffApp />;
}

function TermPicker() {
  const [term, setTerm] = useState("t1");
  return <Picker label="Term" value={term} onPick={setTerm} options={[{ key: "t3", label: "2025/26 · Term 3" }, { key: "t1", label: "2026/27 · Term 1" }]} />;
}

/** The bare shell for one of the comps' people, every menu item drawn (the comp's own board). */
function shell(persona: Persona) {
  const port = sampleStaff(persona);
  const me = port.me();
  const view = (landingFor(me.role!) ?? "today") as StaffView;
  return (
    <Frame school={SCHOOL} me={me} view={view} go={nop} built={all} embedded={false} theme={theme}>
      <Page title="Programmes" sub="2 programmes · 1 track, 1 school year" picker={<TermPicker />} actions={<Btn kind="primary" icon="plus">New programme</Btn>}>
        <Note>
          The menu of <b>{me.name}</b> ({me.roleName}): the groups their role holds, cut by item.
        </Note>
        <div style={{ height: 420 }} />
      </Page>
    </Frame>
  );
}

function Parts() {
  const [tab, setTab] = useState<"a" | "b" | "c">("a");
  return (
    <Frame school={SCHOOL} me={sampleStaff("ines").me()} view="reports" go={nop} built={all} embedded={false} theme={theme}>
      <Page title="The staff parts" sub="Tabs, figure cards, a table, chips, notes, the small-group rule">
        <Tabs label="Sections" selected={tab} onSelect={setTab} tabs={[{ key: "a", label: "Overview" }, { key: "b", label: "Classes" }, { key: "c", label: "Money" }]} />
        <div className="s-grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
          <Kpi label="Sales so far" value="€1,609.00" sub="1 Sep – 13 Oct" />
          <Kpi label="Refunds" value="€485.70" sub="3 refunds" />
          <Kpi label="Finished recorded courses" value={<Small n={3} />} sub="Term 1" />
          <Kpi label="Attendance" value="94%" sub="B1 Evenings" />
        </div>
        <Card title="Enrolments by way in" right={<Chip tone="t-info">Term 1</Chip>}>
          <Table
            label="Enrolments by way in"
            cols={["Way in", "Enrolments"]}
            rows={[
              ["Added by the office", <Mono>22</Mono>],
              ["Paid once or in parts", <Mono>29</Mono>],
              ["Company seats", <Small n={1} />],
              ["مريم الحسيني", <Small n={4} />],
            ]}
          />
        </Card>
        <div className="row wrap">
          <Chip tone="t-pos" icon="circle-check">Paid</Chip>
          <Chip tone="t-warn">Due</Chip>
          <Chip tone="t-danger">Overdue</Chip>
          <Chip>Draft</Chip>
        </div>
        <Note staff icon="lock">Staff note: only the office sees this.</Note>
        <Note tone="t-warn" icon="circle-alert">A warning in the school's words.</Note>
      </Page>
    </Frame>
  );
}

/** A screen of the owner's drawn at a given state, inside the frame. */
/** O4 with Kofi's course back in review after an edit (the comp's queue; the sample's course is on sale). */
function O4({ persona = "head", dialog = null }: { persona?: Persona; dialog?: "handover" | null }) {
  const port = sampleStaff(persona);
  const [d, setD] = useState<InstructorsData | null>(null);
  useEffect(() => {
    void loadInstructors(port).then((x) => setD({ ...x, courses: x.courses.map((c) => (c["instructor_id"] === 9 ? { ...c, state: "review" } : c)) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return d === null ? null : <Instructors port={port} preload={d} dialog={dialog} />;
}

/** E7 as Daniel on B1 Evenings' session 9, its code shown at 19:05 as the comp's (`D.SESSION_CODE`). */
function E7({ at, open = null }: { at: string; open?: "quiz" | "file" | null }) {
  const port = sampleStaff("daniel");
  staff.set({ port, view: "liveclass", school: SCHOOL, theme });
  const [d, setD] = useState<LiveData | null>(null);
  useEffect(() => {
    void port.rows("sessions").then(async (rows) => {
      const s9 = rows.find((s) => s["class_id"] === 1 && s["n"] === 9)!;
      const x = await loadLive(port, s9["id"]);
      // The comp's marks for session 9 (`D.ATTENDANCE[9]`): the sample stops at session 8.
      const marks = (ATTENDANCE as Record<number, { name: string; mark: string; note: string | null }[]>)[9]!;
      const idOf = (name: string) => x.people.find((p) => p["name"] === name)?.["id"];
      const attendance = marks.filter((m) => m.mark !== "not yet").map((m, i) => ({ id: 9000 + i, session_id: s9["id"], class_id: s9["class_id"], person_id: idOf(m.name), mark: m.mark, by: "code" }));
      const notes = marks.filter((m) => m.note !== null).map((m, i) => ({ id: 9100 + i, person_id: idOf(m.name), from_on: "2026-10-13", to_on: "2026-10-13", reason: "other", note: m.note }));
      setD({ ...x, attendance, notes: [...x.notes, ...notes], session: { ...x.session, code: "7QK4MZ", code_opened_at: "2026-10-13T18:05:00.000Z", state: "live" } });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return d === null ? null : <LiveClass port={port} preload={d} sessionId={String(d.session["id"])} now={at} open={open} />;
}

/** E2s: Kofi's course back in review after an edit (the sample's is on sale). */
function E2Kofi() {
  const port = sampleStaff("kofi");
  const [d, setD] = useState<CoursesData | null>(null);
  useEffect(() => {
    void loadCourses(port).then((x) => setD({ ...x, courses: x.courses.map((c) => ({ ...c, state: "review" })) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return d === null ? null : <Courses port={port} preload={d} tab="details" />;
}

/** E2s's FernUSG variant: a German school ("Brücke Sprachen"). */
function E2Fern() {
  const port = sampleStaff("head");
  const [d, setD] = useState<CoursesData | null>(null);
  useEffect(() => {
    void loadCourses(port).then((x) => setD({ ...x, settings: { ...x.settings!, country: "DE", school_name: "Brücke Sprachen" } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return d === null ? null : <Courses port={port} preload={d} tab="details" />;
}

function owned(view: StaffView, body: ReactNode, persona: Persona = "ines") {
  const port = sampleStaff(persona);
  staff.set({ port, view, school: SCHOOL, theme });
  return (
    <Frame school={SCHOOL} me={port.me()} view={view} go={nop} built={all} embedded={false} theme={theme}>
      {body}
    </Frame>
  );
}

/** Two who finished before certificates came by themselves: listed, each with its button. */
const finishedPort = sampleStaff("head");
{
  const certified = new Set((await finishedPort.rows("courses")).filter((c) => c["certificate_on"] === true).map((c) => String(c["id"])));
  const given = new Set((await finishedPort.rows("certificates")).map((c) => String(c["enrolment_id"])));
  const open = (await finishedPort.rows("enrolments")).filter((e) => certified.has(String(e["course_id"])) && !given.has(String(e["id"])) && e["state"] === "active");
  for (const e of open.slice(0, 2)) await finishedPort.update("enrolments", e["id"]!, { complete: 1, completed_at: "2026-10-09T18:05:00Z" });
}

const setUp = (n: number) => {
  const port = sampleStaff("ines");
  return owned("setup", <SetUp port={port} start={n} preload={{ settings: sampleRows()["settings"]![0]!, courses: [] }} />);
};

/** The slice-14 walk: `walk-<persona>-<view>`, the real app as that person on that screen (never as an admin). */
function walk(b: string): ReactNode | null {
  // T15a: a screen reached with an id takes it after the view (`walk-daniel-outline-7`).
  const m = /^walk-([a-z]+)-([a-z]+)(?:-([A-Za-z0-9_]+))?$/.exec(b);
  return m === null ? null : screen(m[1] as Persona, m[2] as StaffView, m[3] ?? null);
}

/** An assignment's id in the sample, by its title. */
const assignmentId = (title: string) => String(sampleRows()["assignments"]!.find((a) => a["title"] === title)!["id"]);
/** A lesson's id in the sample, by its title. */
const lessonId = (title: string) => String(sampleRows()["lessons"]!.find((l) => l["title"] === title)!["id"]);
/** A course's id in the sample, by its title. */
const courseId = (title: string) => String(sampleRows()["courses"]!.find((c) => c["title"] === title)!["id"]);
// T18 peer panels: Daniel's Unit 3 opinion paragraph.
const daniel = sampleStaff("daniel");
const peer = await loadPeer(daniel);
const unit3 = peer.assignments.find((a) => a["title"] === "Unit 3 opinion paragraph")!;
// T18 recordings: B1 Evenings' session 9, once it has ended.
const rec = await loadRecordings(daniel);
const b1Class = rec.classes.find((c) => String(c["name"]).startsWith("B1 Evenings"))!;
const session9 = rec.sessions.find((x) => x["class_id"] === b1Class["id"] && x["n"] === 9)!;
// T18 affiliates: finance's O6 with the card loaded.
const affiliates = await loadAffiliates(sampleStaff("beatriz"));
// T18 bundles: the head's O1 with Work English.
const headProgrammes = await loadProgrammes(sampleStaff("head"));
const workEnglish = headProgrammes.offers.find((o) => o["title"] === "Work English" && o["seats"] !== true)!;

// T15b: E6 Classes (Daniel's B1 Evenings; the office's German A2 waiting list; the move sheet once the office opened a
// Saturday group), E11 Students and E12 records (Aylin for Daniel, Leo for Marta).
const t15Daniel = sampleStaff("daniel");
const t15DanielAll = await loadClassesAll(t15Daniel);
const t15Rui = sampleStaff("rui");
const t15B1 = t15DanielAll.classes.classes.find((c) => c["name"] === "B1 Evenings")!;
await t15Rui.create("classes", { name: "B1 Evenings — Saturday group", course_id: t15B1["course_id"], term_id: t15B1["term_id"], state: "planned" });
const t15RuiAll = await loadClassesAll(t15Rui);
const t15Person = (name: string) => String(t15DanielAll.people.people.find((p) => p["name"] === name)!["id"]);
const t15Class = (name: string) => String(t15DanielAll.classes.classes.find((c) => c["name"] === name)!["id"]);
const t15Marta = sampleStaff("marta");
const t15MartaAll = await loadClassesAll(t15Marta);

const t15Grading = { d: await loadGrading(t15Daniel), peer: await loadPeer(t15Daniel) };
// E9 as the comp draws it: Omar's post reported and not yet decided (the sample keeps the moment after Daniel hid it).
const t15Talk = await loadDiscussion(t15Daniel);
const t15TalkOpen = { ...t15Talk, reports: t15Talk.reports.map((r) => ({ ...r, state: "open" })), decisions: [], posts: t15Talk.posts.map((p) => (p["id"] === 5 ? { ...p, hidden: false } : p)) };
const t15Kofi = sampleStaff("kofi");
const t15KofiTalk = await loadDiscussion(t15Kofi);
const t15MartaTalk = await loadTalk(t15Marta);
const t15Att = { daniel: await loadAttendance(t15Daniel), marta: await loadAttendance(t15Marta) };

const BOARDS: Record<string, () => ReactNode> = {
  // T15a: E1 Today as Daniel (P3 E1, +1024, +Arabic with `dir=rtl`), and E1r's Leonor and Kofi.
  e1: () => owned("today", <Today port={sampleStaff("daniel")} />, "daniel"),
  "e1-leonor": () => owned("today", <Today port={sampleStaff("leonor")} />, "leonor"),
  "e1-kofi": () => owned("today", <Today port={sampleStaff("kofi")} />, "kofi"),
  // T15a: E2 Courses as Daniel (P3 E2, its Ways in on Business English Emails, read-only for a teacher) and as the head;
  // E2s: Kofi's course sent back to review, the Certificates and Export tabs, the FernUSG switch on a German school.
  e2: () => owned("courses", <Courses port={sampleStaff("daniel")} />, "daniel"),
  "e2-head": () => owned("courses", <Courses port={sampleStaff("head")} />, "head"),
  "e2-new": () => owned("courses", <Courses port={sampleStaff("head")} dialog="new" />, "head"),
  "e2-kofi": () => owned("courses", <E2Kofi />, "kofi"),
  "e2-certificates": () => owned("courses", <Courses port={sampleStaff("daniel")} tab="certificates" />, "daniel"),
  "e2-io": () => owned("courses", <Courses port={sampleStaff("head")} tab="io" />, "head"),
  "e2-fern": () => owned("courses", <E2Fern />, "head"),
  // T15a: E3 the outline of B1 Evenings — Term 1 for its class (P3 E3), and its release dialog for Unit 5.
  e3: () => owned("courses", <Outline port={sampleStaff("daniel")} courseId={courseId("B1 Evenings — Term 1")} />, "daniel"),
  // T15a: E4 the lesson editor on B1 Evenings' "Making polite requests" (P3 E4), with the comp's text; its link dialog.
  e4: () => owned("courses", <LessonEditor port={sampleStaff("daniel")} lessonId={lessonId("Making polite requests")} />, "daniel"),
  "e4-link": () => owned("courses", <LessonEditor port={sampleStaff("daniel")} lessonId={lessonId("Making polite requests")} link />, "daniel"),
  "e4-work": () => owned("courses", <LessonEditor port={sampleStaff("daniel")} lessonId={lessonId("Complaints")} />, "daniel"),
  // T15a: E5 B1 Evenings' Unit 4 check (locked: students have started), and the extra-time dialog.
  e5: () => owned("courses", <QuizSettings port={sampleStaff("daniel")} assignmentId={assignmentId("Unit 4 check")} />, "daniel"),
  "e5-extra": () => owned("courses", <QuizSettings port={sampleStaff("daniel")} assignmentId={assignmentId("Unit 4 check")} dialog />, "daniel"),
  // T15a: E7 the live panel at 440 (P3 E7 During, 19:05, the comp's code shown at 19:05; After, 20:00), and its quiz pick.
  e7: () => <E7 at="2026-10-13T18:05:00.000Z" />,
  "e7-done": () => <E7 at="2026-10-13T19:40:00.000Z" />,
  "e7-quiz": () => <E7 at="2026-10-13T18:05:00.000Z" open="quiz" />,
  "e3-spanish": () => owned("courses", <Outline port={sampleStaff("head")} courseId={courseId("Spanish Starter")} />, "head"),
  // T15b
  e8: () => owned("grading", <Grading port={t15Daniel} preload={t15Grading.d} peer={t15Grading.peer} />, "daniel"),
  "e8-essay": () => owned("grading", <Grading port={t15Daniel} preload={t15Grading.d} peer={t15Grading.peer} open="a1" />, "daniel"),
  e9: () => owned("discussion", <Discussion port={t15Daniel} preload={t15TalkOpen} />, "daniel"),
  "e9-decided": () => owned("discussion", <Discussion port={t15Daniel} preload={t15Talk} />, "daniel"),
  e9k: () => owned("discussion", <Discussion port={t15Kofi} preload={t15KofiTalk} />, "kofi"),
  e16: () => owned("inbox", <Messages port={t15Marta} preload={t15MartaTalk} />, "marta"),
  e10: () => owned("inbox", <Messages port={t15Marta} preload={t15MartaTalk} tab="announcements" />, "marta"),
  e13: () => owned("attendance", <Attendance port={t15Daniel} preload={t15Att.daniel} />, "daniel"),
  e13m: () => owned("attendance", <Attendance port={t15Marta} preload={t15Att.marta} />, "marta"),
  e6: () => owned("classes", <Classes port={t15Daniel} preload={t15DanielAll} />, "daniel"),
  "e6-office": () => owned("classes", <Classes port={t15Rui} preload={t15RuiAll} classId={t15Class("German A2 Intensive")} />, "rui"),
  e6s: () => owned("classes", <Classes port={t15Rui} preload={t15RuiAll} classId={t15Class("B1 Evenings")} move={t15Person("Lucas Ferreira")} />, "rui"),
  e11: () => owned("classes", <Classes port={t15Daniel} preload={t15DanielAll} tab="students" />, "daniel"),
  e12: () => owned("classes", <Classes port={t15Daniel} preload={t15DanielAll} tab="students" record={t15Person("Aylin Demir")} />, "daniel"),
  e12m: () => owned("classes", <Classes port={t15Marta} preload={t15MartaAll} tab="students" record={t15Person("Leo Santos")} />, "marta"),
  // T18: E15 Gradebook (Daniel's B1 Evenings; Marta's Teen B1 with paper marks), its two dialogs.
  e15: () => owned("gradebook", <Gradebook port={sampleStaff("daniel")} />, "daniel"),
  "e15-marta": () => owned("gradebook", <Gradebook port={sampleStaff("marta")} courseId={courseId("Teen B1 — 2026/27")} />, "marta"),
  "e15-weights": () => owned("gradebook", <Gradebook port={sampleStaff("daniel")} dialog="weights" />, "daniel"),
  "e15-item": () => owned("gradebook", <Gradebook port={sampleStaff("marta")} courseId={courseId("Teen B1 — 2026/27")} dialog="item" />, "marta"),
  // T18: E14 Certificates as the head (the comp's rows span two teachers' courses: a teacher sees only their own), its
  // revoke dialog (E14s), and a course picked for the look's expiry.
  e14: () => owned("certificates", <Certificates port={sampleStaff("head")} today="2026-10-13" />, "head"),
  "e14-due": () => owned("certificates", <Certificates port={finishedPort} today="2026-10-13" />, "head"),
  "e14-revoke": () => owned("certificates", <Certificates port={sampleStaff("head")} today="2026-10-13" dialog />, "head"),
  "e14-course": () => owned("certificates", <Certificates port={sampleStaff("daniel")} today="2026-10-13" courseId={courseId("B1 Evenings — Term 1")} />, "daniel"),
  // T18: the peer review panels T15 mounts (E4's lesson kind, E8's context, who reviewed whom), shown here on their own.
  "e4-peer": () => owned("gradebook", <Page title="Lesson editor" sub="Unit 3 · Peer review · paragraph"><PeerSettings port={daniel} d={peer} assignment={unit3} onSaved={nop} /></Page>, "daniel"),
  "e8-peer": () => owned("gradebook", <Page title="Grading"><PeerRoster port={daniel} d={peer} assignmentId={unit3["id"]} now="2026-10-13T08:20:00.000Z" onChanged={nop} /><Card><PeerContext d={peer} personId={peer.people.find((p) => p["name"] === "Elif Kaya")!["id"]} /></Card></Page>, "daniel"),
  // T18: E7's After (the comp's 440 px panel) and a class's recordings, for T15's live class.
  "e7-after": () => owned("gradebook", <Page title="Live class"><div className="card pad" style={{ maxWidth: 440 }}><RecordingAdd port={daniel} d={rec} sessionId={session9["id"]} now="2026-10-13T20:00:00.000Z" onAdded={nop} /></div></Page>, "daniel"),
  "e7-recordings": () => owned("gradebook", <Page title="Classes"><ClassRecordings port={daniel} d={rec} classId={b1Class["id"]} onChanged={nop} /></Page>, "daniel"),
  o3: () => owned("admissions", <Admissions port={sampleStaff("rui")} />, "rui"),
  "o3-confirm": () => owned("admissions", <Admissions port={sampleStaff("rui")} sheet={{ confirm: "3" }} />, "rui"),
  "o3-active": () =>
    owned(
      "admissions",
      <ConfirmLink
        port={sampleStaff("rui")}
        link={{ id: 3 }}
        guardian="Rita Costa"
        student="Maya Costa"
        staffName={() => "Rui Matos"}
        onDone={nop}
        onClose={nop}
        done={{ id: 3, state: "active", office_check: "code on a letter", office_confirmed_at: "2026-10-13T09:10:00Z", office_confirmed_by: "rui" }}
      />,
      "rui",
    ),
  "o3-invitations": () => owned("admissions", <Admissions port={sampleStaff("rui")} tab="invitations" />, "rui"),
  "o3-import": () => owned("admissions", <Admissions port={sampleStaff("rui")} tab="import" />, "rui"),
  o4: () => owned("instructors", <O4 />, "head"),
  "o4-owner": () => owned("instructors", <O4 persona="ines" />, "ines"),
  "o4-handover": () => owned("instructors", <O4 dialog="handover" />, "head"),
  o10: () => owned("memberships", <Memberships port={sampleStaff("beatriz")} />, "beatriz"),
  "o10-member": () => owned("memberships", <Memberships port={sampleStaff("beatriz")} open={{ member: "3" }} />, "beatriz"),
  "o10-price": () => owned("memberships", <Memberships port={sampleStaff("beatriz")} open={{ dialog: "price" }} />, "beatriz"),
  "o10-plan": () => owned("memberships", <Memberships port={sampleStaff("beatriz")} open={{ dialog: "plan" }} />, "beatriz"),
  o12: () => owned("notices", <Notices port={sampleStaff("beatriz")} />, "beatriz"),
  "o12-open": () => owned("notices", <Notices port={sampleStaff("beatriz")} open="2" />, "beatriz"),
  "o12-office": () => owned("notices", <Notices port={sampleStaff("rui")} open="2" />, "rui"),
  o1: () => owned("programmes", <Programmes port={sampleStaff("rui")} />, "rui"),
  "o1-refused": () => owned("programmes", <Programmes port={sampleStaff("rui")} close="2" />, "rui"),
  // T18: E2s "Export and import", the panel T15 mounts in E2's tab (a 520 px card, as the comp's state).
  "e2s-export": () => owned("today", <div className="card pad" style={{ width: 520 }}><CourseIO port={sampleStaff("head")} courseId={headProgrammes.courses.find((c) => c["title"] === "Business English Emails")!["id"]} /></div>, "head"),
  // T18: O1 as the head, with the bundle editor (new; Work English cut from 99 to 89).
  "o1-head": () => owned("programmes", <Programmes port={sampleStaff("head")} />, "head"),
  "o1-bundle-new": () => owned("programmes", <Programmes port={sampleStaff("head")} bundle={null} />, "head"),
  "o1-bundle": () => owned("programmes", <Programmes port={sampleStaff("head")} preload={headProgrammes} bundle={workEnglish} />, "head"),
  o2: () => owned("timetable", <Timetable port={sampleStaff("rui")} />, "rui"),
  "o2-change": () => owned("timetable", <Timetable port={sampleStaff("rui")} sheet />, "rui"),
  o7: () => owned("reportcards", <ReportCards port={sampleStaff("rui")} />, "rui"),
  "o7-publish": () => owned("reportcards", <ReportCards port={sampleStaff("rui")} dialog="publish" />, "rui"),
  "o7-publish2": () => owned("reportcards", <ReportCards port={sampleStaff("rui")} dialog="publish2" />, "rui"),
  "o7-transcript": () => owned("reportcards", <ReportCards port={sampleStaff("rui")} dialog="transcript" />, "rui"),
  o6: () => owned("earnings", <Earnings port={sampleStaff("beatriz")} />, "beatriz"),
  "o6-kofi": () => owned("earnings", <Earnings port={sampleStaff("kofi")} />, "kofi"),
  "o6-payout1": () => owned("earnings", <Earnings port={sampleStaff("beatriz")} payout={1} />, "beatriz"),
  "o6-payout2": () => owned("earnings", <Earnings port={sampleStaff("beatriz")} payout={2} />, "beatriz"),
  // T18: O6 with the Affiliates card (Ella), loaded up front.
  "o6-affiliates": () => owned("earnings", <Earnings port={sampleStaff("beatriz")} affiliates={affiliates} />, "beatriz"),
  o5: () => owned("fees", <Fees port={sampleStaff("beatriz")} />, "beatriz"),
  "o5-live": () => owned("fees", <Fees port={liveFees().port} />, "beatriz"),
  "o5-record": () => owned("fees", <Fees port={sampleStaff("beatriz")} record="TSR-2026-0143" />, "beatriz"),
  o8: () => owned("reports", <Reports port={sampleStaff("head")} />, "head"),
  "o8-office": () => owned("reports", <Reports port={sampleStaff("rui")} />, "rui"),
  o9: () => owned("settings", <Settings port={sampleStaff("ines")} preload={sampleRows()["settings"]![0]!} />),
  "o9-de": () => owned("settings", <Settings port={sampleStaff("ines")} preload={{ ...sampleRows()["settings"]![0]!, country: "DE", school_name: "Brücke Sprachen" }} />),
  o11: () => setUp(1),
  "o11-2": () => setUp(2),
  "o11-3": () => setUp(3),
  "o11-4": () => setUp(4),
  "o11-5": () => setUp(5),
  "shell-owner": () => shell("ines"),
  "shell-head": () => shell("head"),
  "shell-office": () => shell("rui"),
  "shell-finance": () => shell("beatriz"),
  "shell-kofi": () => shell("kofi"),
  parts: () => <Parts />,
  confirm: () => (
    <div className="lp" data-theme={theme} dir={dir} style={{ minHeight: 600 }}>
      <Confirm title="Publish Teen B1's report cards?" confirm="Publish 5 report cards" typed="TEEN B1" onConfirm={nop} onCancel={nop}>
        <p className="sub">Students and their guardians see them at once. You can take one back for a day.</p>
      </Confirm>
    </div>
  ),
  toast: () => (
    <div className="lp" data-theme={theme} dir={dir} style={{ minHeight: 300 }}>
      <Toast text="Term 1's dates saved" undo={nop} onDone={nop} />
    </div>
  ),
  "app-office": () => screen("rui", "today"),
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
    <I18nProvider locale={lang} dir={dir}>{BOARDS[board]?.() ?? walk(board) ?? index}</I18nProvider>
  </StrictMode>,
);
