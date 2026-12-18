/**
 * E5 Quiz on the sample, as Daniel: Unit 4 check's settings saved (and refused when wrong), locked by the students who
 * started it, opened now for the live class, extra time given and taken away, the Forms addresses (a new quiz and an
 * existing one), a key linked; the screen's words.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { extraTimeOf, formsAddress, fromPath, isLocked, quizPatch, startedBy } from "../../lib/quiz.ts";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import QuizSettings, { contextOf, linkForm, loadQuiz, openNow, saveQuiz, setExtraTime } from "./QuizSettings.tsx";

const t = translator("en-US");
const KEY = "0b5c7a7e-3f2d-4c1b-9a8e-1d2c3b4a5f60";
async function unit4(persona: "daniel" | "leonor" = "daniel") {
  const port = sampleStaff(persona);
  const id = (await port.rows("assignments")).find((a) => a["title"] === "Unit 4 check")!["id"];
  return { port, id, d: await loadQuiz(port, id) };
}

describe("E5's rule", () => {
  it("reads a form into the host row's patch, refusing what can't be", () => {
    const at = (w: string) => `${w}:00.000Z`;
    expect(quizPatch({ attempts: "2", minutes: "20", opens: "2026-10-08T19:30", closes: "2026-10-18T22:59", reveal: "after_close" }, at)).toEqual({ attempts: 2, minutes: 20, opens_at: "2026-10-08T19:30:00.000Z", due_at: "2026-10-18T22:59:00.000Z", reveal: "after_close" });
    expect(quizPatch({ attempts: "0", minutes: "", opens: "", closes: "", reveal: "never" }, at)).toBe("attempts");
    expect(quizPatch({ attempts: "1", minutes: "999", opens: "", closes: "", reveal: "never" }, at)).toBe("minutes");
    expect(quizPatch({ attempts: "1", minutes: "", opens: "2026-10-18T10:00", closes: "2026-10-08T10:00", reveal: "never" }, at)).toBe("window");
  });
  it("names Forms' addresses: a new quiz with the lesson's title, an existing one by its key, back to the app's quiz", () => {
    const from = fromPath("learning-platform", 1);
    expect(from).toBe("/a/learning-platform/quiz-settings/1");
    expect(formsAddress({ id: 1, title: "Unit 4 check", form_id: null }, from, "B1 Evenings — Term 1 › Unit 4 › Unit 4 check")).toBe(
      "/add-ons/forms/forms/quizzes/new?from=%2Fa%2Flearning-platform%2Fquiz-settings%2F1&context=B1+Evenings+%E2%80%94+Term+1+%E2%80%BA+Unit+4+%E2%80%BA+Unit+4+check&title=Unit+4+check",
    );
    expect(formsAddress({ id: 1, form_id: KEY }, from, "x")).toMatch(new RegExp(`^/add-ons/forms/forms/quizzes/${KEY}\\?from=`));
  });
});

describe("E5's writes", () => {
  it("Unit 4 check is locked by the students who started; its settings still save", async () => {
    const { port, id, d } = await unit4();
    expect(startedBy(d.attempts)).toBe(3);
    expect(isLocked(d.assignment, d.attempts)).toBe(true);
    expect(contextOf(d)).toBe("B1 Evenings — Term 1 › Unit 4 check");
    const row = await saveQuiz(port, d.assignment, { attempts: "3", minutes: "25", opens: "2026-10-08T20:30", closes: "2026-10-19T23:59", reveal: "after_hand_in" }, t);
    expect(row).toMatchObject({ attempts: 3, minutes: 25, opens_at: "2026-10-08T19:30:00.000Z", due_at: "2026-10-19T22:59:00.000Z", reveal: "after_hand_in" });
    await expect(saveQuiz(port, d.assignment, { attempts: "3", minutes: "", opens: "2026-10-19T20:30", closes: "2026-10-08T23:59", reveal: "never" }, t)).rejects.toThrow("close after it opens");
    await openNow(port, d.assignment, "2026-10-13T18:10:00.000Z");
    expect((await loadQuiz(port, id)).assignment["opened_live_at"]).toBe("2026-10-13T18:10:00.000Z");
  });
  it("gives a student extra time and takes it away; links a quiz Forms made, never anything else", async () => {
    const { port, id, d } = await unit4();
    const member = d.members[0]!;
    await setExtraTime(port, member, 25);
    let now = await loadQuiz(port, id);
    expect(extraTimeOf(now.members, now.classes, now.people).map((x) => x.percent)).toEqual([25]);
    await setExtraTime(port, member, 0);
    now = await loadQuiz(port, id);
    expect(extraTimeOf(now.members, now.classes, now.people)).toEqual([]);
    await expect(linkForm(port, now.assignment, "42", t)).rejects.toThrow("isn't a quiz");
    expect(await linkForm(port, now.assignment, KEY.toUpperCase(), t)).toMatchObject({ form_id: KEY });
  });
  it("an assistant reads it and may change none of it", async () => {
    const { port, d } = await unit4("leonor");
    await expect(saveQuiz(port, d.assignment, { attempts: "2", minutes: "", opens: "", closes: "", reveal: "never" }, t)).rejects.toThrow();
    await expect(openNow(port, d.assignment, "2026-10-13T18:10:00.000Z")).rejects.toThrow();
    await expect(setExtraTime(port, d.members[0]!, 25)).rejects.toThrow();
  });
});

describe("E5's screen", () => {
  it("draws the comp's parts", async () => {
    const { port, d } = await unit4();
    const out = renderToStaticMarkup(
      <I18nProvider>
        <QuizSettings port={port} preload={d} assignmentId={String(d.assignment["id"])} />
      </I18nProvider>,
    );
    for (const w of ["Quiz", "Unit 4 check · settings", "Attempts", "Time limit (minutes)", "Opens", "Closes", "Show correct answers", "After the window closes", "Extra time", "Add a student", "Write the questions in Forms", "Open now, for the live class", "Questions and answers are locked because 3 students have started.", "Make a copy to change them.", "Make a copy", "Dates, attempts and extra time can still change."]) expect(out, w).toContain(w);
    expect(out).toContain('href="/add-ons/forms/forms/quizzes/new?from=%2Fa%2Flearning-platform%2Fquiz-settings%2F');
  });
});
