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
import { CourseIO, exportName, loadCourseSource, reportLines } from "./CourseIO.tsx";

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

describe("export and import wait", () => {
  it.todo("a quiz's questions travel in the zip once Forms exports a form (T12, CR-FORMS)");
  it.todo("uploaded lesson files travel in the zip, and an import uploads them, once LA33 lands");
});
