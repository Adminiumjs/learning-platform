/**
 * E8 Grading on the sample: Daniel's queue (two paragraphs and three Unit 4 essays, oldest first), the marks added up
 * with the engine's scored part, "Save and next" as the teacher (a gradebook column made on the first mark), the
 * assistant marking where a column exists and refused where none does, and who may not grade.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff, type Persona } from "../../staff/sampleStaff.ts";
import Grading, { criteriaOf, formsLink, itemFor, loadGrading, outOfOf, queueOf, saveGrade, totalOf } from "./Grading.tsx";
import { loadPeer } from "./Peer.tsx";
import { nowOf } from "./teach.ts";

const t = translator("en-US");
const draw = async (persona: Persona) => {
  const port = sampleStaff(persona);
  const peer = port.me().can("peer_assignments", "read") ? await loadPeer(port) : null;
  return renderToStaticMarkup(
    <I18nProvider>
      <Grading port={port} preload={await loadGrading(port)} peer={peer} />
    </I18nProvider>,
  );
};
const nameOf = (d: Awaited<ReturnType<typeof loadGrading>>, id: unknown) => String(d.people.find((p) => p["id"] === id)?.["name"]);

describe("E8's queue", () => {
  it("Daniel's: work handed in and essays waiting, oldest first", async () => {
    const port = sampleStaff("daniel");
    const d = await loadGrading(port);
    const q = queueOf(d, port.me());
    expect(q.map((p) => [nameOf(d, p.personId), p.assignment["title"], p.kind])).toEqual([
      ["Tiago Almeida", "Unit 3 opinion paragraph", "work"],
      ["Aylin Demir", "Unit 4 check", "essay"],
      ["Rafael Gomes", "Unit 4 check", "essay"],
      ["Elif Kaya", "Unit 3 opinion paragraph", "work"],
      ["Sven Larsson", "Unit 4 check", "essay"],
    ]);
    // Marta teaches none of it.
    const marta = sampleStaff("marta");
    expect(queueOf(await loadGrading(marta), marta.me())).toEqual([]);
  });
  it("Aylin's essay is out of 10 (28 points, 18 scored by the engine): 8 makes 22 / 28 = 79%", async () => {
    const port = sampleStaff("daniel");
    const d = await loadGrading(port);
    const aylin = queueOf(d, port.me()).find((p) => p.kind === "essay")!;
    expect(outOfOf(aylin)).toBe(10);
    expect(criteriaOf(d, aylin.assignment)).toEqual([]);
    expect(totalOf(aylin, [], ["8"], t)).toEqual({ mark: 8, outOf: 10, whole: 22, wholeOf: 28, percent: 79 });
    expect(() => totalOf(aylin, [], ["11"], t)).toThrow("from 0 to 10");
    expect(() => totalOf(aylin, [], [""], t)).toThrow();
    // A rubric with points marks each criterion.
    expect(totalOf(aylin, [{ name: "Task", max: 4 }, { name: "Language", max: 3 }, { name: "Form", max: 3 }], ["3", "3", "2"], t)).toMatchObject({ mark: 8, whole: 22, percent: 79 });
  });
  it("draws the queue, the piece, the scored part and the peer context", async () => {
    const out = await draw("daniel");
    expect(out).toContain("Save and next");
    expect(out).toContain("Tiago Almeida · Unit 3 opinion paragraph");
    expect(out).toContain("Percent · pass 60");
    expect(out).toContain('aria-current="true"');
    expect(out).toContain("Context, not a mark");
    expect(formsLink(12)).toBe("/add-ons/forms/forms/quizzes/12?from=%2Fapps%2Flearning-platform%2Fstaff%2Fgrading");
  });
  it("the office and finance don't grade", async () => {
    expect(await draw("rui")).toContain("Grading is for the teachers");
    expect(await draw("beatriz")).toContain("Grading is for the teachers");
  });
});

describe("E8's writes", () => {
  it("the teacher saves Aylin's essay: a Unit 4 check column is made, the grade names the attempt, the queue moves on", async () => {
    const port = sampleStaff("daniel");
    let d = await loadGrading(port);
    const aylin = queueOf(d, port.me()).find((p) => p.kind === "essay")!;
    const grade = await saveGrade(port, d, aylin, totalOf(aylin, [], ["8"], t), "Say by when you need a reply.", nowOf(port), t);
    d = await loadGrading(port);
    const item = d.items.find((i) => i["assignment_id"] === aylin.assignment["id"])!;
    expect(item).toMatchObject({ title: "Unit 4 check", out_of: 28, typed: false });
    expect(d.categories.find((c) => c["id"] === item["category_id"])!["name"]).toBe("Quizzes");
    expect(grade).toMatchObject({ mark: 22, attempt_id: aylin.row["id"], graded_by: "daniel", released: true, comment: "Say by when you need a reply." });
    expect(queueOf(d, port.me()).map((p) => p.key)).not.toContain(aylin.key);
  });
  it("the teacher grades a paragraph: the submission moves to graded", async () => {
    const port = sampleStaff("daniel");
    let d = await loadGrading(port);
    const tiago = queueOf(d, port.me())[0]!;
    await saveGrade(port, d, tiago, totalOf(tiago, [], ["75"], t), "", nowOf(port), t);
    d = await loadGrading(port);
    expect(d.submissions.find((s) => s["id"] === tiago.row["id"])!["state"]).toBe("graded");
    expect(d.grades.find((g) => g["submission_id"] === tiago.row["id"])).toMatchObject({ mark: 75, comment: null });
  });
  it("the assistant marks where the gradebook has a column, and is refused making one", async () => {
    const port = sampleStaff("leonor");
    const d = await loadGrading(port);
    const q = queueOf(d, port.me());
    expect(q.length).toBe(5);
    await expect(itemFor(port, d, q[0]!.assignment, t)).rejects.toThrow("no column in the gradebook");
    const withItem = { ...d, items: [...d.items, { id: 999, course_id: q[1]!.assignment["course_id"], assignment_id: q[1]!.assignment["id"], out_of: 28 }] };
    expect(await saveGrade(port, withItem, q[1]!, totalOf(q[1]!, [], ["9"], t), "", nowOf(port), t)).toMatchObject({ mark: 23, graded_by: "leonor" });
  });
  it("finance may not write a grade", async () => {
    const port = sampleStaff("beatriz");
    await expect(port.create("grades", { mark: 1 })).rejects.toThrow("may not create grades");
  });
});
