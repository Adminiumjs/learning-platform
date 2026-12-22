import { describe, expect, it } from "vitest";

import { courseFile, exportZip, planImport, writeImport, type CourseSource } from "./format.ts";
import { sanitiseMarkdown } from "./sanitise.ts";
import { crc32, readZip, writeZip } from "./zip.ts";

const enc = new TextEncoder();
const AT = "2026-10-13T08:20:00.000Z";

const src: CourseSource = {
  course: { id: 7, title: "Business English Emails", subtitle: "Clear mail at work", description: "## What you'll learn\n- Subject lines", level: "B1", kind: "recorded", drip_days: 7, certificate_on: true, certificate_months: 24, grade_scale: "percent", pass_mark: 60, price: 59, instructor_id: 3, state: "published" },
  modules: [
    { id: 11, course_id: 7, title: "Writing", position: 2, summary: null },
    { id: 10, course_id: 7, title: "Basics", position: 1, summary: "Start here" },
  ],
  lessons: [
    { id: 21, course_id: 7, module_id: 10, title: "Subject lines", position: 1, kind: "video", body: "Watch.", minutes: 6, preview: true, needs_check: false },
    { id: 22, course_id: 7, module_id: 11, title: "Replies", position: 2, kind: "text", body: "Read <b>this</b>.", minutes: null, preview: false, needs_check: false },
  ],
  media: [
    { id: 31, lesson_id: 21, kind: "video_link", link: "https://vimeo.com/123", position: 1 },
    { id: 32, lesson_id: 22, kind: "file", file: "files/abc/handout.pdf", position: 1 },
  ],
  prerequisites: [{ id: 41, course_id: 7, lesson_id: 22, needs_lesson_id: 21 }],
  rubrics: [{ id: 51, course_id: 7, title: "Email", criteria: [{ name: "Clarity", levels: [{ label: "Good", points: 4 }] }] }],
  assignments: [
    { id: 61, course_id: 7, lesson_id: 22, kind: "work", title: "Write a reply", instructions: "One paragraph.", points: 10, rubric_id: 51, attempts: 1, reveal: "after_close", opens_at: "2026-10-01", form_id: null },
    { id: 62, course_id: 7, lesson_id: 21, kind: "quiz", title: "Check", instructions: null, points: 5, rubric_id: null, attempts: 2, reveal: "after_hand_in", form_id: 9 },
  ],
};

describe("the zip", () => {
  it("reads back what it wrote, CRC checked", () => {
    expect(crc32(enc.encode("123456789"))).toBe(0xcbf43926);
    const z = writeZip([{ name: "a.txt", bytes: enc.encode("hello") }, { name: "d/b.json", bytes: enc.encode("{}") }]);
    expect(readZip(z).map((e) => [e.name, new TextDecoder().decode(e.bytes)])).toEqual([["a.txt", "hello"], ["d/b.json", "{}"]]);
    const bad = z.slice();
    bad[30 + 5] ^= 1; // a byte of a.txt
    expect(() => readZip(bad)).toThrow("crc");
    expect(() => writeZip([{ name: "../x", bytes: new Uint8Array() }])).toThrow("bad name");
  });
});

describe("D47: imports are re-sanitised", () => {
  it("drops raw HTML, other link schemes and outside images; keeps https and mailto", () => {
    const s = sanitiseMarkdown('Hi <script>alert(1)</script> [ok](https://x.pt/a) [bad](javascript:alert(1)) ![p](https://evil.io/t.png) [m](mailto:a@b.pt) <!-- c -->');
    expect(s.text).toBe("Hi alert(1) [ok](https://x.pt/a) bad p [m](mailto:a@b.pt) ");
    expect(s.removed).toEqual({ html: 3, links: 1, images: 1 });
  });
});

describe("export", () => {
  it("carries the outline by keys, no ids, no students, no price; waits for questions and files", () => {
    const f = courseFile(src, AT);
    expect(f.course).not.toHaveProperty("price");
    expect(f.course).not.toHaveProperty("instructor_id");
    expect(f.course).not.toHaveProperty("state");
    expect(f.modules.map((m) => [m.key, m["title"]])).toEqual([["m1", "Basics"], ["m2", "Writing"]]);
    expect(f.lessons.map((l) => [l.key, l.module, l.needs, l.links.length])).toEqual([["l1", "m1", [], 1], ["l2", "m2", ["l1"], 0]]);
    expect(f.assignments.map((a) => [a["title"], a.lesson, a.rubric])).toEqual([["Write a reply", "l2", "r1"], ["Check", "l1", null]]);
    expect(JSON.stringify(f)).not.toMatch(/"id"|opens_at|form_id/);
    // A lesson's file is carried in the zip (LA33); a quiz's questions are Forms' (CR-FORMS).
    expect(f.lessons[1]!.files).toEqual([{ path: "files/l2-1-handout.pdf", name: "handout.pdf", kind: "file", captions_language: null, seconds: null, position: 1 }]);
    expect(f.waiting).toEqual([{ what: "questions", title: "Check", ask: "CR-FORMS" }]);
  });
});

describe("import", () => {
  it("round trip: a new draft course with the same outline, its HTML taken out", async () => {
    const plan = planImport(exportZip(src, AT));
    if (typeof plan === "string") throw new Error(plan);
    expect(plan.report).toMatchObject({ html: 2, links: 0, images: 0, droppedLinks: 0 });
    expect(plan.report.waiting).toHaveLength(2);
    const made: [string, Record<string, unknown>][] = [];
    let n = 100;
    const course = await writeImport({ create: async (ref, v) => (made.push([ref, v]), { ...v, id: n++ }) }, plan, " (imported)");
    expect(course).toMatchObject({ id: 100, title: "Business English Emails (imported)", state: "draft", owner: "school" });
    expect(made.map(([r]) => r)).toEqual(["courses", "modules", "modules", "lessons", "lesson_media", "lessons", "lesson_prerequisites", "rubrics", "assignments", "assignments"]);
    expect(made.find(([r, v]) => r === "lessons" && v["title"] === "Replies")![1]).toMatchObject({ body: "Read this.", module_id: 102, course_id: 100 });
    expect(made.find(([r]) => r === "lesson_prerequisites")![1]).toEqual({ course_id: 100, lesson_id: 105, needs_lesson_id: 103 });
    expect(made.find(([r, v]) => r === "assignments" && v["title"] === "Write a reply")![1]).toMatchObject({ lesson_id: 105, rubric_id: 107 });
  });
  it("a course keeps its kind through a file, so a live one never comes back as recorded", () => {
    for (const kind of ["recorded", "live_online", "in_person", "mixed"]) {
      const file = courseFile({ ...src, course: { ...src.course, kind } }, AT);
      const plan = planImport(writeZip([{ name: "course.json", bytes: enc.encode(JSON.stringify(file)) }]));
      if (typeof plan === "string") throw new Error(plan);
      expect(plan.course["kind"]).toBe(kind);
    }
  });
  it("refuses what is not ours, and reads every field by its own rule", () => {
    expect(planImport(enc.encode("not a zip at all, sorry"))).toBe("not_a_zip");
    expect(planImport(writeZip([{ name: "x.txt", bytes: enc.encode("x") }]))).toBe("no_course");
    expect(planImport(writeZip([{ name: "course.json", bytes: enc.encode(JSON.stringify({ format: "other" })) }]))).toBe("other_format");
    expect(planImport(writeZip([{ name: "course.json", bytes: enc.encode(JSON.stringify({ format: "adminium-learning-platform/course", version: 9 })) }]))).toBe("newer_version");
    const hostile = {
      format: "adminium-learning-platform/course",
      version: 1,
      course: { title: "X", kind: "rocket", pass_mark: 1e9, state: "published", open: true, price: 0 },
      modules: [],
      lessons: [{ key: "l1", title: "A", kind: "text", body: "ok", links: [{ link: "javascript:alert(1)" }, { link: "https://youtu.be/x" }], needs: ["l1", "l9"] }],
      rubrics: [],
      assignments: [{ title: "Q", kind: "quiz", lesson: "l1", rubric: "r9", attempts: -3 }],
    };
    const plan = planImport(writeZip([{ name: "course.json", bytes: enc.encode(JSON.stringify(hostile)) }]));
    if (typeof plan === "string") throw new Error(plan);
    expect(plan.course).toMatchObject({ kind: "recorded", pass_mark: null });
    expect(plan.course).not.toHaveProperty("state");
    expect(plan.course).not.toHaveProperty("open");
    expect(plan.lessons[0]).toMatchObject({ links: ["https://youtu.be/x"], needs: [] });
    expect(plan.report.droppedLinks).toBe(1);
    expect(plan.assignments[0]).toMatchObject({ lesson: "l1", rubric: null, row: { attempts: 1 } });
  });
});
