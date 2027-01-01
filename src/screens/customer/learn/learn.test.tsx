import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { catalogueOf, termWeek } from "../../../data/catalogue.ts";
import type { Holding, OutlineModule } from "../../../data/port.ts";
import { SAMPLE_MOMENT } from "../../../data/sample.ts";
import { SAMPLE_SESSION_CODE, sampleCatalogueRows, sampleExtras, sampleRows, sampleSource } from "../../../data/sampleSource.ts";
import { schoolOf } from "../../../data/schoolRow.ts";
import { addDays, mondayOf } from "../../../i18n/format.ts";
import { I18nProvider } from "../../../i18n/index.tsx";
import { dueFrom, firstLock, joinable, liveNow, nextLesson } from "./agenda.ts";
import Live, { liveStep } from "./Live.tsx";
import Schedule, { Feed } from "./Schedule.tsx";
import { AcademyToday, MyLearning, SchoolToday } from "./Today.tsx";

const rows = sampleRows();
const cat = catalogueOf(sampleCatalogueRows(rows), sampleExtras(rows));
const school = schoolOf(rows["settings"]![0]!);
const nop = () => undefined;
const html = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);
const now = new Date(SAMPLE_MOMENT).toISOString();
const today = now.slice(0, 10);
const monday = mondayOf(today);
const weekOf = (as: string) => sampleSource({ as }).agenda(monday, addDays(monday, 6));
const course = (title: string) => cat.courses.find((c) => c.title === title)!;

describe("the sample's clock and term", () => {
  it("stands at Tue 13 Oct 2026, week 5 of 14 of Term 1", () => {
    expect(sampleSource().now()).toBe(SAMPLE_MOMENT);
    expect(monday).toBe("2026-10-12");
    const w = termWeek(cat, today)!;
    expect([w.term.name, w.week, w.of]).toEqual(["Term 1", 5, 14]);
    expect(termWeek(cat, "2026-12-25")).toBeNull();
  });
  it("lists Term 1's public holidays", () => {
    const w = termWeek(cat, today)!;
    expect(cat.breaks.filter((b) => b.kind === "holiday" && b.termId === w.term.id).map((b) => b.from)).toEqual(["2026-10-05", "2026-11-01", "2026-12-01", "2026-12-08"]);
  });
});

describe("Aylin's week (S7b, S15)", () => {
  it("holds sessions 9 and 10, the peer review, the complaint draft and the quiz's second attempt", async () => {
    const a = await weekOf("aylin.demir@example.com");
    expect(a.items.map((i) => `${i.kind}:${i.kind === "session" ? i.n : i.title}`)).toEqual(["session:9", "peer:Unit 3 opinion paragraph", "session:10", "work:A complaint e-mail", "quiz:Unit 4 check"]);
    expect(a.items.find((i) => i.kind === "peer")).toMatchObject({ left: 1, of: 2 });
    expect(a.items.find((i) => i.kind === "work")).toMatchObject({ draftSaved: true, handedIn: false });
    expect(a.items.find((i) => i.kind === "quiz")).toMatchObject({ attemptsLeft: 1, nextAttempt: 2 });
    expect(a.copyTo).toBeNull();
  });
  it("tonight's class is session 9, not yet open; the work is due by date", async () => {
    const a = await weekOf("aylin.demir@example.com");
    const s = liveNow(a.items, now)!;
    expect(s.n).toBe(9);
    expect(joinable(s, now)).toBe(false);
    expect(joinable(s, "2026-10-13T17:50:00.000Z")).toBe(true);
    expect(dueFrom(a.items, now).map((d) => d.kind)).toEqual(["peer", "work", "quiz"]);
  });
  it("renders S7b: the class, the due list, the week and Unit 5's lock", async () => {
    const a = await weekOf("aylin.demir@example.com");
    const lock = firstLock(await sampleSource({ as: "aylin.demir@example.com" }).outline(course("B1 Evenings — Term 1").id), now);
    expect(lock).toEqual({ module: "Unit 5 · Meetings", opensAt: "2026-10-15T18:00:00.000Z" });
    const out = html(<AcademyToday school={school} agenda={a} now={now} week={{ week: 5, of: 14 }} lock={lock} onLive={nop} />);
    for (const s of ["Tonight’s live class", "Opens at 19:00", "Peer review · Unit 3 opinion paragraph", "Draft saved", "1 attempt left", "Week 5 of 14", "Unit 5 · Meetings opens"]) expect(out).toContain(s);
    // No work page yet (slice 5): the rows are not buttons.
    expect(out).not.toContain('class="due-row" type');
  });
  it("renders S15's week, list and holidays; the calendar link only when it is offered", async () => {
    const a = await weekOf("aylin.demir@example.com");
    const props = { school, title: "Schedule", agenda: a, monday, today, week: { week: 5, of: 14 }, holidays: cat.breaks.filter((b) => b.kind === "holiday") };
    const out = html(<Schedule {...props} onFeed={nop} />);
    for (const s of ["B1 Evenings · session 9", "Live online · recorded", "Peer review ends", "A complaint e-mail due", "Public holidays:", "Add to my calendar", 'aria-current="date"']) expect(out).toContain(s);
    expect(html(<Schedule {...props} />)).not.toContain("Add to my calendar");
  });
});

describe("Leo's day (S7c)", () => {
  it("reads his Wednesday room change, Friday's cover teacher, Marta's notice and his guardian's copy", async () => {
    const a = await weekOf("leo.santos@example.com");
    expect(a.changes).toMatchObject([
      { kind: "room", on: "2026-10-14", room: "Room 4", usualRoom: "Room 2" },
      { kind: "substitute", on: "2026-10-16", teacher: "Tomás Reis" },
    ]);
    expect(a.notices).toMatchObject([{ from: "Marta Ferreira", body: "Wednesday we meet in Room 4. Bring your reading log." }]);
    expect(a.copyTo).toBe("Carla Santos");
    expect(a.items.find((i) => i.kind === "quiz")).toMatchObject({ title: "Vocabulary 3", minutes: 25, extraTime: true });
  });
  it("renders S7c", async () => {
    const a = await weekOf("leo.santos@example.com");
    const out = html(<SchoolToday school={school} name="Leo" agenda={a} now={now} term={{ name: "Term 1", week: 5 }} onWork={nop} />);
    for (const s of ["Hi Leo", "No Teen B1 class today.", "Room change:", "Wednesday", "Room 4", "not Room 2", "Tomás Reis teaches this Friday", "25 min with your extra time", "Start", "Your guardian Carla Santos gets a copy"]) expect(out).toContain(s);
  });
});

describe("My learning (S7)", () => {
  it("picks up at the lesson after the ones done, or says when its unit opens", () => {
    const outline: OutlineModule[] = [
      { id: "1", title: "Unit 1", lessons: [{ id: "a", title: "One", preview: true, opensAt: null }] },
      { id: "2", title: "Unit 2", lessons: [{ id: "b", title: "Two", preview: false, opensAt: "2026-10-20T18:00:00.000Z" }] },
    ];
    expect(nextLesson(outline, 0, now)).toEqual({ open: true, id: "a", position: 1, title: "One" });
    expect(nextLesson(outline, 1, now)).toEqual({ open: false, module: "Unit 2", opensAt: "2026-10-20T18:00:00.000Z" });
    expect(nextLesson(outline, 1, "2026-10-21T00:00:00.000Z")).toMatchObject({ open: true, title: "Two" });
    expect(nextLesson(outline, 2, now)).toBeNull();
  });
  it("renders Aylin's courses, her certificate and her credits", async () => {
    const port = sampleSource({ as: "aylin.demir@example.com" });
    const [holdings, certs, [member]] = await Promise.all([port.holdings(), port.certificates(), port.memberships()]);
    const emails = course("Business English Emails").id;
    const next = { [emails]: nextLesson(await port.outline(emails), 3, now) };
    const out = html(<MyLearning cat={cat} school={school} holdings={holdings} certificates={certs} member={member} next={next} onResume={nop} onUseCredit={nop} onCourses={nop} />);
    for (const s of ["My learning", "Lesson 4 · Saying no politely", "Through a Pick 3 credit", "Portuguese for Newcomers (A1)", "CRT-0000000001", "2</bdi> credits left until", "Sat 31 Oct", "Use one"]) expect(out).toContain(s);
    // The finished course is not one to continue; no certificate page yet, so no button.
    expect(out).not.toContain(">Certificate<");
  });
  it("a finished course without a certificate stays to be opened, also once the school adds a lesson to it", async () => {
    const port = sampleSource({ as: "aylin.demir@example.com" });
    const emails = course("Business English Emails").id;
    const draw = (more: Partial<Holding>) => html(<MyLearning cat={cat} school={school} holdings={[{ courseId: emails, way: "paid", state: "active", lessonsDone: 12, lessonsOf: 12, finishedAt: null, ...more }]} certificates={[]} member={undefined} next={{}} onResume={nop} onUseCredit={nop} onCourses={nop} />);
    expect(await port.holdings()).not.toEqual([]);
    for (const out of [draw({}), draw({ lessonsOf: 13, finishedAt: "2026-10-01T18:00:00Z" })]) {
      expect(out).toContain("Open Business English Emails");
      expect(out).not.toContain("Resume");
    }
    expect(draw({ lessonsOf: 13 })).toContain("Resume");
  });
  it("a learner with nothing held is sent to the courses", () => {
    expect(html(<MyLearning cat={cat} school={school} holdings={[]} certificates={[]} member={undefined} next={{}} onResume={nop} onUseCredit={nop} onCourses={nop} />)).toContain("Find a course");
  });
});

describe("the live class (S16)", () => {
  it("knows session 9: recorded, kept 90 days, its agenda and quiz", async () => {
    const l = await sampleSource({ as: "aylin.demir@example.com" }).liveSession("9");
    expect(l).toMatchObject({ n: 9, className: "B1 Evenings", recorded: true, keepDays: 90, recording: null, present: false });
    expect(l.agenda.find((a) => a.now)?.title).toBe("Interrupting politely");
  });
  it("a wrong code is refused; the teacher's marks the learner present", async () => {
    const port = sampleSource({ as: "aylin.demir@example.com" });
    expect(await port.sendSessionCode("9", "AAAA")).toBe(false);
    expect(await port.sendSessionCode("9", SAMPLE_SESSION_CODE.toLowerCase())).toBe(true);
    expect((await port.liveSession("9")).present).toBe(true);
  });
  it("goes before → during → after", () => {
    const l = { endsAt: "2026-10-13T19:30:00.000Z" };
    expect(liveStep(l, now, false)).toBe("before");
    expect(liveStep(l, "2026-10-13T18:05:00.000Z", true)).toBe("during");
    expect(liveStep(l, "2026-10-13T19:31:00.000Z", true)).toBe("after");
  });
  it("renders each step", async () => {
    const l = await sampleSource({ as: "aylin.demir@example.com" }).liveSession("9");
    const draw = (step: "before" | "during" | "after", over = {}) =>
      html(<Live school={school} live={{ ...l, ...over }} now={now} step={step} sending={false} wrongCode={false} onJoin={nop} onCode={nop} onAsk={nop} onBack={nop} />);
    expect(draw("before")).toContain("I understand · join the meeting");
    expect(draw("before")).toContain("removed after <bdi");
    const during = draw("during");
    for (const s of ["Enter the session code", "Interrupting politely", "Quiz opened by Daniel", "Unit 5 phrases.pdf", "Ask the teacher"]) expect(during).toContain(s);
    expect(during).not.toContain("Open the quiz");
    expect(draw("after", { recording: { url: "https://r.example/9", removeOn: "2027-01-11" }, present: true })).toContain("Watch the recording");
    expect(draw("after")).toContain("The recording shows here once the teacher adds it.");
  });
});

describe("the calendar link (S15f)", () => {
  it("resets to a new link", async () => {
    const port = sampleSource({ as: "aylin.demir@example.com" });
    const first = await port.calendarFeed();
    expect(await port.resetCalendarFeed()).not.toBe(first);
  });
  it("asks once more before it resets", () => {
    const out = html(<Feed link="https://tessera.example/feed/u/x" sending={false} onCopy={nop} onReset={nop} />);
    expect(out).toContain("Reset the link");
    expect(out).toContain("Anyone with this link sees your timetable.");
  });
});

