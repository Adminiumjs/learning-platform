/**
 * E2s "Export and import" on the sample: Business English Emails exported and imported back as a new draft, as
 * the head; the panel's words; who may not.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { courseFile, exportZip, planImport, writeImport } from "../../lib/course-io/format.ts";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import { CourseIO, courseZip, exportName, loadCourseSource, reportLines } from "./CourseIO.tsx";

const t = translator("en-US");
const AT = "2026-10-13T08:20:00.000Z";

async function emails(port = sampleStaff("head")) {
  const course = (await port.rows("courses")).find((c) => c["title"] === "Business English Emails")!;
  return { port, course, src: await loadCourseSource(port, course["id"]) };
}

describe("export and import on the sample", () => {
  it("Business English Emails: its outline, none of its students", async () => {
    const { src } = await emails();
    expect(src.lessons.length).toBeGreaterThan(0);
    const f = courseFile(src, AT);
    expect(f.lessons).toHaveLength(src.lessons.length);
    expect(f.modules).toHaveLength(src.modules.length);
    expect(JSON.stringify(f)).not.toMatch(/"id"|enrol|person|student/i);
    expect(exportName("Business English Emails", AT)).toBe("business-english-emails-2026-10-13.zip");
  });
  it("imported back as a new draft, the original untouched", async () => {
    const { port, course, src } = await emails();
    const plan = planImport(exportZip(src, AT));
    if (typeof plan === "string") throw new Error(plan);
    const made = await writeImport(port, plan, t("io.suffix"));
    expect(made).toMatchObject({ title: "Business English Emails (imported)", state: "draft" });
    expect(made["id"]).not.toBe(course["id"]);
    const copy = await loadCourseSource(port, made["id"]);
    expect(copy.lessons.map((l) => l["title"]).sort()).toEqual(src.lessons.map((l) => l["title"]).sort());
    expect((await loadCourseSource(port, course["id"])).lessons).toHaveLength(src.lessons.length);
    expect(reportLines(plan, t)[0]).toBe(`${src.lessons.length} lessons in ${src.modules.length} modules, ${src.assignments.length} assignments.`);
  });
  it("the office may not make a course, so may not import", async () => {
    const { src } = await emails(sampleStaff("rui"));
    const plan = planImport(exportZip(src, AT));
    if (typeof plan === "string") throw new Error(plan);
    await expect(writeImport(sampleStaff("rui"), plan, "")).rejects.toThrow();
  });
});

describe("the panel", () => {
  const draw = async (persona: "head" | "kofi") => {
    const port = sampleStaff(persona);
    staff.set({ port, school: "Tessera Languages" });
    const course = (await port.rows("courses"))[0]!;
    return renderToStaticMarkup(
      <I18nProvider>
        <CourseIO port={port} courseId={course["id"]} />
      </I18nProvider>,
    );
  };
  it("the head: the comp's words and both buttons; an instructor: none", async () => {
    const head = await draw("head");
    for (const s of ["Export and import", "A zip with the outline, lessons, quizzes and files. No students, no answers.", "Export the course", "Import a course"]) expect(head).toContain(s);
    const kofi = await draw("kofi");
    expect(kofi).not.toContain("Export the course");
    expect(kofi).toContain("the head&#x27;s and the owner&#x27;s");
  });
});

describe("a lesson's files (LA33)", () => {
  it("travel in the zip, read through the staff session, and an import sends each again for its new lesson", async () => {
    const lessonFile = { id: 7, lesson_id: 1, kind: "captions", file: "fil_abc", captions_language: "en", position: 1 };
    const src = { course: { title: "C" }, modules: [], lessons: [{ id: 1, title: "L", position: 1 }], media: [lessonFile], prerequisites: [], rubrics: [], assignments: [] };
    const read: string[] = [];
    const port = { bytes: async (path: string) => (read.push(path), { bytes: new TextEncoder().encode("WEBVTT\n"), filename: "x.vtt" }) } as never;
    const zip = await courseZip(port, src, "2026-10-13T09:00:00.000Z");
    expect(read).toEqual(["/api/v1/files/fil_abc/content"]);
    const plan = planImport(zip);
    if (typeof plan === "string") throw new Error(plan);
    expect(plan.report.waiting).toEqual([]);
    expect(plan.lessons[0]!.files.map((f) => [f.kind, f.captions_language, new TextDecoder().decode(f.bytes)])).toEqual([["captions", "en", "WEBVTT\n"]]);
    const made: [string, Record<string, unknown>][] = [];
    const sent: string[] = [];
    await writeImport({ create: async (ref, values) => (made.push([ref, values]), { id: made.length }), upload: async (_blob, target) => (sent.push(`${target.table}.${target.column} ${target.filename}`), "fil_new") }, plan, " (copy)");
    expect(sent).toEqual(["lesson_media.file fil_abc"]);
    expect(made.find(([ref]) => ref === "lesson_media")![1]).toMatchObject({ kind: "captions", file: "fil_new", captions_language: "en" });
  });
  it("a file whose bytes can't be read is listed as not carried", async () => {
    const src = { course: { title: "C" }, modules: [], lessons: [{ id: 1, title: "L", position: 1 }], media: [{ id: 7, lesson_id: 1, kind: "file", file: "fil_x", position: 1 }], prerequisites: [], rubrics: [], assignments: [] };
    const plan = planImport(await courseZip({ bytes: async () => Promise.reject(new Error("gone")) } as never, src, "2026-10-13T09:00:00.000Z"));
    if (typeof plan === "string") throw new Error(plan);
    expect(plan.report.waiting).toEqual([{ what: "file", title: "L: fil_x", ask: "LA33" }]);
  });
  it("a film on the video service stays there: never read, and listed as not carried", async () => {
    const src = { course: { title: "C" }, modules: [], lessons: [{ id: 1, title: "L", position: 1 }], media: [{ id: 7, lesson_id: 1, kind: "video", file: "vid_abc", position: 1 }], prerequisites: [], rubrics: [], assignments: [] };
    const read: string[] = [];
    const plan = planImport(await courseZip({ bytes: async (path: string) => (read.push(path), { bytes: new Uint8Array([1]), filename: null }) } as never, src, AT));
    if (typeof plan === "string") throw new Error(plan);
    expect(read).toEqual([]);
    expect(plan.report.waiting).toEqual([{ what: "file", title: "L: video", ask: "LA33" }]);
  });
  it("a quiz's questions travel in the zip as Forms published them (LA34, Forms 1.0.52), and come back as a draft quiz; a quiz this person can't read waits", async () => {
    const definition = { v: 1, kind: "quiz", languages: ["en-US"], defaultLanguage: "en-US", title: { "en-US": "Check" }, questions: [{ id: "qa", kind: "short", label: { "en-US": "Past of go?" } }] };
    const form = { id: "4a7d2c91-3b6e-4f0a-9c58-2e1b7d3f6a40", name: "Check", kind: "quiz", definition: { ...definition, questions: [] }, published: { definition, settings: {} } };
    const quiz = { id: 3, kind: "quiz", title: "Check", form_id: form.id, attempts: 1 };
    const other = { id: 4, kind: "quiz", title: "Hidden", form_id: "9b1f0a3d-5e7c-4b21-8c6f-1c2b0e4d5a7c", attempts: 1 };
    const src = { course: { title: "C" }, modules: [], lessons: [], media: [], prerequisites: [], rubrics: [], assignments: [quiz, other], forms: [form] };
    const f = courseFile(src, AT);
    expect(f.assignments[0]!.quiz).toEqual({ name: "Check", definition });
    expect(f.waiting).toEqual([{ what: "questions", title: "Hidden", ask: "CR-FORMS" }]);
    const plan = planImport(exportZip(src, AT));
    if (typeof plan === "string") throw new Error(plan);
    const made: [string, Record<string, unknown>][] = [];
    const quizzes: string[] = [];
    await writeImport({ create: async (ref, values) => (made.push([ref, values]), { id: made.length }), quiz: async (copy) => (quizzes.push(JSON.stringify(copy.definition)), "f-new") }, plan, " (copy)");
    expect(quizzes).toEqual([JSON.stringify(definition)]);
    expect(made.filter(([ref]) => ref === "assignments").map(([, v]) => [v["title"], v["form_id"] ?? null])).toEqual([["Check", "f-new"], ["Hidden", null]]);
  });
});
