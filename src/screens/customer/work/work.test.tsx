import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SAMPLE_MOMENT } from "../../../data/sample.ts";
import { sampleRows, sampleSource } from "../../../data/sampleSource.ts";
import { schoolOf } from "../../../data/schoolRow.ts";
import { zonedInstant } from "../../../i18n/format.ts";
import { I18nProvider } from "../../../i18n/index.tsx";
import Assignment, { wordsIn } from "./Assignment.tsx";
import PeerReview from "./PeerReview.tsx";
import { QuizResult, QuizRules, QuizTake } from "./Quiz.tsx";

const rows = sampleRows();
const school = schoolOf(rows["settings"]![0]!);
const nop = () => undefined;
const html = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);
const now = new Date(SAMPLE_MOMENT).toISOString();
const assignmentOf = (title: string) => String(rows["assignments"]!.find((a) => a["title"] === title)!["id"]);
const aylin = () => sampleSource({ as: "aylin.demir@example.com" });
const text = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");

describe("S11: the complaint e-mail", () => {
  it("shows the brief, the due time from the school and Aylin's draft", async () => {
    const w = await aylin().work(assignmentOf("A complaint e-mail"));
    expect([w.title, w.dueAt, w.submission?.state, w.submission?.savedAt, w.extension]).toEqual(["A complaint e-mail", "2026-10-15T22:59:00.000Z", "draft", "2026-10-12T21:05:00.000Z", null]);
    const out = text(html(<Assignment school={school} work={w} now={now} sending={null} filesOn onAskMore={nop} onSave={nop} onHandIn={nop} />));
    expect(out).toContain("Due Thu 15 Oct, 23:59 · in 2 days");
    expect(out).toContain("Write 120–150 words to a delivery company.");
    expect(out).toContain("Draft saved Mon 12 Oct, 22:05 · 17 words");
    expect(out).toContain("Ask for more time");
    expect(out).toContain("Add a file");
  });
  it("Joana's due time is the one her teacher gave", async () => {
    const w = await sampleSource({ as: "joana.pires@example.com" }).work(assignmentOf("A complaint e-mail"));
    expect(w.extension).toEqual({ until: "2026-10-18T22:59:00.000Z", state: "granted" });
    const out = text(html(<Assignment school={school} work={w} now={now} sending={null} filesOn={false} onAskMore={nop} onSave={nop} onHandIn={nop} />));
    expect(out).toContain("Due Sun 18 Oct, 23:59");
    expect(out).toContain("Your teacher gave you until Sun 18 Oct, 23:59.");
    expect(out).not.toContain("Ask for more time");
    expect(out).not.toContain("Add a file");
  });
  it("saves a draft, asks for more time once, and hands in on time", async () => {
    const port = aylin();
    const id = assignmentOf("A complaint e-mail");
    expect(await port.saveDraft(id, "Dear Sir or Madam, more")).toBe(now);
    await port.askExtension(id, "2026-10-17T22:59:00.000Z");
    await expect(port.askExtension(id, "2026-10-17T22:59:00.000Z")).rejects.toThrow();
    expect((await port.work(id)).extension).toEqual({ until: "2026-10-17T22:59:00.000Z", state: "asked" });
    expect(await port.handIn(id, "Dear Sir or Madam, done", ["letter.pdf"])).toEqual({ late: false });
    const w = await port.work(id);
    expect([w.submission?.state, w.submission?.body, w.submission?.handedInAt]).toEqual(["handed_in", "Dear Sir or Madam, done", now]);
    await expect(port.saveDraft(id, "again")).rejects.toThrow();
  });
  it("shows the released mark and its teacher", () => {
    const w = {
      id: "3",
      scale: "percent" as const,
      passMark: 60,
      courseId: "7",
      courseTitle: "",
      title: "A complaint e-mail",
      instructions: null,
      dueAt: null,
      extension: null,
      points: 20,
      lateAllowed: false,
      submission: { state: "graded" as const, body: "Dear…", savedAt: null, handedInAt: "2026-10-15T20:10:00.000Z", late: false, files: [] },
      grade: { mark: 78, outOf: 100, comment: "Clear and polite.", by: "Daniel Okafor" },
    };
    const out = text(html(<Assignment school={school} work={w} now={now} sending={null} filesOn onSave={nop} onHandIn={nop} />));
    expect(out).toContain("78%");
    expect(out).toContain("Marked by Daniel Okafor");
    expect(out).toContain("Clear and polite.");
    expect(out).not.toContain("Save draft");
  });
  it("asks for the school's 23:59, whatever the device's zone", () => {
    expect([
      zonedInstant("2026-10-17", "23:59", "Europe/Lisbon"),
      zonedInstant("2027-01-10", "23:59", "Europe/Lisbon"),
      zonedInstant("2026-10-17", "09:00", "Asia/Tokyo"),
      zonedInstant("2026-10-17", "09:00", "Not/AZone"),
    ]).toEqual(["2026-10-17T22:59:00.000Z", "2027-01-10T23:59:00.000Z", "2026-10-17T00:00:00.000Z", "2026-10-17T09:00:00.000Z"]);
  });
  it("counts words as a word processor does", () => {
    expect([wordsIn(""), wordsIn("  one "), wordsIn("Dear Sir or Madam,\nI am")]).toEqual([0, 1, 6]);
  });
});

describe("S12: Aylin's peer review", () => {
  it("opens on the paragraph still to review, without its author, and feedback only", async () => {
    const port = aylin();
    const p = await port.peerReview(assignmentOf("Unit 3 opinion paragraph"));
    expect(p.items.map((i) => i.sent)).toEqual([true, false]);
    expect(p.questions.map((q) => q.levels.join("/"))).toEqual(["Yes/Partly/Not yet", "Yes/Partly/Not yet", "Yes/Partly/Not yet"]);
    const out = text(html(<PeerReview school={school} peer={p} sending={false} onSend={nop} onDone={nop} />));
    expect(out).toContain("1 of 2 done");
    expect(out).toContain("Paragraph 2 of 2 · the author's name and file names are hidden");
    expect(out).toContain("In my opinion, working from home is better for most people.");
    expect(out).not.toMatch(/Tiago|Elif|mark \d/);
    await port.sendFeedback(p.items[1]!.id, ["Yes", "Partly", "Not yet"], "Give an example for the second reason.");
    const after = await port.peerReview(p.assignmentId);
    expect(after.items.every((i) => i.sent)).toBe(true);
    expect(text(html(<PeerReview school={school} peer={after} sending={false} onSend={nop} onDone={nop} />))).toContain("All your feedback is sent.");
  });
  it("shows the work's files by number, never by the author's file name (T18)", async () => {
    const p = await aylin().peerReview(assignmentOf("Unit 3 opinion paragraph"));
    expect(p.items.every((i) => i.files.length === 0)).toBe(true);
    const withFiles = { ...p, items: p.items.map((i, k) => (k === 1 ? { ...i, files: ["File 1.docx", "File 2.mp3"] } : i)) };
    const out = text(html(<PeerReview school={school} peer={withFiles} sending={false} onSend={nop} onDone={nop} />));
    expect(out).toContain("Files (named without the author)");
    expect(out).toContain("File 1.docx");
    expect(out).toContain("File 2.mp3");
  });
});

describe("S13: the Unit 4 check", () => {
  it("lists the rules with one attempt left, and the first attempt's result", async () => {
    const q = await aylin().quiz(assignmentOf("Unit 4 check"));
    expect([q.minutes, q.attempts, q.taken.length, q.teacherMarked]).toEqual([20, 2, 1, [8]]);
    const out = text(html(<QuizRules school={school} quiz={q} now={now} refused={null} starting={false} onStart={nop} onSignIn={nop} />));
    for (const s of [
      "20 minutes once you start",
      "2 attempts · 1 left",
      "Open until Sun 18 Oct, 23:59",
      "Answers shown after Sun 18 Oct",
      "Question 8 is marked by your teacher",
      "Start attempt 2",
      "14 / 18 on the scored part",
      "Your essay is waiting for a grade.",
    ])
      expect(out).toContain(s);
  });
  it("gives Leo his extra time on Vocabulary 3, from a pool", async () => {
    const q = await sampleSource({ as: "leo.santos@example.com" }).quiz(assignmentOf("Vocabulary 3"));
    expect([q.minutes, q.baseMinutes, q.extraTime, q.pool]).toEqual([25, 20, 25, { draw: 6, of: 10 }]);
    const out = text(html(<QuizRules school={school} quiz={q} now={now} refused={null} starting={false} onStart={nop} onSignIn={nop} />));
    expect(out).toContain("25 min extra time instead of 20");
    expect(out).toContain("6 questions drawn for you from 10.");
  });
  it("starts attempt 2 on the school's clock, keeps answers, and hands in; then none are left", async () => {
    const port = aylin();
    const id = assignmentOf("Unit 4 check");
    const start = await port.startAttempt(id);
    if ("refused" in start) throw new Error(start.refused);
    expect([start.attempt.n, start.attempt.endsAt, start.questions.length]).toEqual([2, "2026-10-13T08:40:00.000Z", 8]);
    expect(start.questions.some((q) => "key" in q)).toBe(false);
    await port.saveAnswer(start.attempt.id, 3, [0, 2]);
    const again = await port.startAttempt(id);
    expect("refused" in again ? null : again.answers).toEqual({ 3: [0, 2] });
    const done = await port.handInAttempt(start.attempt.id);
    expect([done.state, done.late, done.essayWaiting]).toEqual(["handed_in", false, true]);
    expect(await port.startAttempt(id)).toEqual({ refused: "no_attempts" });
  });
  it("draws question 3 with its points, the timer and the nav", async () => {
    const port = aylin();
    const q = await port.quiz(assignmentOf("Unit 4 check"));
    const start = await port.startAttempt(q.id);
    if ("refused" in start) throw new Error(start.refused);
    const out = html(<QuizTake school={school} quiz={q} start={{ ...start, answers: { 1: 1, 2: 1, 3: [0] } }} first={2} saving={false} onAnswer={nop} onHandIn={nop} />);
    expect(text(out)).toContain("Unit 4 check · attempt 2 of 2");
    expect(text(out)).toContain("Ends at 09:40");
    expect(text(out)).toContain("Question 3 of 8 · 4 points");
    expect(text(out)).toContain("Which openings suit a complaint e-mail? Choose all that apply.");
    expect(out.match(/aria-current="step"/g)).toHaveLength(1);
    expect(out.match(/qn done/g)).toHaveLength(2);
  });
  it("refuses before it opens and when the session ends first, and says what a late hand-in kept", async () => {
    const q = await aylin().quiz(assignmentOf("Unit 4 check"));
    expect(text(html(<QuizRules school={school} quiz={q} now={now} refused={{ reason: "not_open", opensAt: "2026-10-19T08:00:00.000Z" }} starting={false} onStart={nop} onSignIn={nop} />))).toContain(
      "This quiz opens Mon 19 Oct, 09:00.",
    );
    expect(text(html(<QuizRules school={school} quiz={q} now={now} refused={{ reason: "session_ends" }} starting={false} onStart={nop} onSignIn={nop} />))).toContain("Sign in again");
    const late = { ...q.taken[0]!, late: true, endsAt: "2026-10-13T08:41:00.000Z" };
    expect(text(html(<QuizResult school={school} quiz={q} attempt={late} />))).toContain("Handed in after the time: your answers up to 09:41 were kept.");
  });
});
