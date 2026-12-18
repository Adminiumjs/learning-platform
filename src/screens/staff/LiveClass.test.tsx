/**
 * E7 Live class on the sample, as Daniel at 19:05 on Tue 13 Oct (session 9 of B1 Evenings): the phase, the code and
 * when it expires (the gate's 15 minutes), who is here, marks written, a quiz and a file opened now; Leonor marks but
 * shows no code; the panel's words, and After with T18's recording.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import { attendanceOf, CODE_MINUTES, codeOf, countsOf, markWrite, phaseOf, questionsOf } from "../../lib/live.ts";
import { CLASS_ACCESS } from "../../manifest/gates.ts";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import LiveClass, { loadLive, mark, newCode, openQuizNow, shareNow } from "./LiveClass.tsx";

const AT = "2026-10-13T18:05:00.000Z";
async function s9(persona: "daniel" | "leonor" = "daniel") {
  const port = sampleStaff(persona);
  const id = (await port.rows("sessions")).find((s) => s["class_id"] === 1 && s["n"] === 9)!["id"];
  return { port, id, d: await loadLive(port, id) };
}

describe("E7's rule", () => {
  it("the code's minutes are the gate's", () => {
    const entry = (CLASS_ACCESS as readonly { sessionCode?: { minutes: number } }[]).find((e) => e.sessionCode !== undefined)!;
    expect(CODE_MINUTES).toBe(entry.sessionCode!.minutes);
  });
  it("before, during, after; a code shown at 19:05 expires at 19:20", async () => {
    const { d } = await s9();
    expect([phaseOf(d.session, "2026-10-13T17:00:00.000Z"), phaseOf(d.session, AT), phaseOf(d.session, "2026-10-13T19:31:00.000Z")]).toEqual(["before", "during", "after"]);
    const shown = { ...d.session, code: "7QK4MZ", code_opened_at: AT };
    expect(codeOf(shown, "2026-10-13T18:10:00.000Z")).toEqual({ code: "7QK4MZ", expires: "2026-10-13T18:20:00.000Z" });
    expect(codeOf(shown, "2026-10-13T18:21:00.000Z")).toBeNull();
    expect(codeOf(d.session, AT)).toBeNull();
  });
  it("B1 Evenings' fourteen students, none marked yet for session 9; a mark is a create, then a move", async () => {
    const { d } = await s9();
    const here = attendanceOf(d, d.session, "2026-10-13");
    expect(countsOf(here)).toMatchObject({ of: 14, here: 0 });
    const w = markWrite(d.session, here[0]!, "late");
    expect(w).toMatchObject({ create: { session_id: d.session["id"], mark: "late", by: "staff" } });
    expect(markWrite(d.session, { ...here[0]!, row: { id: 5, mark: "late" } }, "late")).toBeNull();
    expect(markWrite(d.session, { ...here[0]!, row: { id: 5, mark: "late" } }, "present")).toEqual({ update: { id: 5, patch: { mark: "present", by: "staff" } } });
  });
  it("questions waiting in the course, newest first", async () => {
    const { d } = await s9();
    expect(questionsOf(d.posts, d.people, d.session["course_id"], "2026-10-01T00:00:00.000Z").map((q) => q.name)).toEqual(["Tiago Almeida", "Kenji Sato", "Mei Lin"]);
  });
});

describe("E7's writes", () => {
  it("Daniel shows a new code, marks a student, opens a quiz and shares a lesson now", async () => {
    const { port, id, d } = await s9();
    await newCode(port, d.session, AT);
    let now = await loadLive(port, id);
    expect(now.session).toMatchObject({ code_opened_at: AT, state: "live" });
    const first = attendanceOf(now, now.session, "2026-10-13")[0]!;
    await mark(port, now.session, first, "present");
    now = await loadLive(port, id);
    expect(attendanceOf(now, now.session, "2026-10-13")[0]!.mark).toBe("present");
    const quiz = now.assignments.find((a) => a["title"] === "Unit 4 check")!;
    await openQuizNow(port, quiz, AT);
    expect((await port.rows("assignments")).find((a) => a["id"] === quiz["id"])!["opened_live_at"]).toBe(AT);
    const lesson = now.lessons.find((l) => l["title"] === "Agendas") ?? now.lessons.find((l) => l["title"] === "Lesson 12")!;
    await shareNow(port, now, lesson, AT);
    expect((await port.rows("class_releases")).find((r) => r["lesson_id"] === lesson["id"] && r["class_id"] === 1)!["opens_at"]).toBe(AT);
  });
  it("Leonor marks attendance; the code, quizzes and files are the teacher's", async () => {
    const { port, d } = await s9("leonor");
    await mark(port, d.session, attendanceOf(d, d.session, "2026-10-13")[0]!, "late");
    await expect(newCode(port, d.session, AT)).rejects.toThrow();
    await expect(openQuizNow(port, d.assignments[0]!, AT)).rejects.toThrow();
  });
});

describe("E7's panel", () => {
  it("During: the comp's words; After: the recording", async () => {
    const { port, d } = await s9();
    const during = renderToStaticMarkup(
      <I18nProvider>
        <LiveClass port={port} preload={{ ...d, session: { ...d.session, code: "7QK4MZ", code_opened_at: AT } }} sessionId={String(d.session["id"])} now={AT} />
      </I18nProvider>,
    );
    for (const w of ["Session 9", "19:00–20:30", "19:05", "Open the meeting", "meet.example.com/tessera-b1", "Recording on.", "Students are told before they join.", "Session code", "7QK4MZ", "Expires", "19:20", "New code", "Attendance", "of", "absent with a note", "Not yet", "and 7 more", "Questions", "Open a quiz now", "Share a file now"]) expect(during, w).toContain(w);
    const after = renderToStaticMarkup(
      <I18nProvider>
        <LiveClass port={port} preload={d} sessionId={String(d.session["id"])} now="2026-10-13T19:40:00.000Z" />
      </I18nProvider>,
    );
    expect(after).toContain("Session 9 has ended");
    expect(after).toContain("Add the recording");
  });
});
