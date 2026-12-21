/**
 * E2s "Export and import" (plan 92 §4.6; comp P3 E2s `designs/plan-92/build/p3.mjs:45`): "A zip with the outline,
 * lessons, quizzes and files. No students, no answers." Export the course; import a zip as a new draft course,
 * re-sanitised (D47), with a report of what was taken out or not brought. The head and the owner (who may make
 * courses); an open-teaching instructor has no export (P3 "Kofi"). The rule is `lib/course-io/`. T15 mounts this
 * panel in E2's tab. Map: `workplan/92-t18/6-export.md`.
 */
import { useId, useRef, useState } from "react";

import { useI18n, type T } from "../../i18n/index.tsx";
import { exportZip, fileContentPath, planImport, writeImport, type CourseSource, type ImportPlan, type ImportProblem, type QuizCopy } from "../../lib/course-io/format.ts";
import { onVideoService } from "../../lib/lesson.ts";
import { Btn, Note } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const of = (rows: Row[], courseId: unknown) => rows.filter((r) => str(r["course_id"]) === str(courseId));

/** Who may export and import: those who may make a course. */
export const canMove = (port: StaffPort) => port.me().can("courses", "create");

/** The course's zip, its lessons' files read through the staff session (LA33); a file that can't be read is listed as waiting. */
export async function courseZip(port: StaffPort, src: CourseSource, at: string): Promise<Uint8Array> {
  const bytes = new Map<string, Uint8Array>();
  for (const m of src.media) {
    const ref = m["file"];
    // A film on the video service stays there: the zip names it as not carried.
    if (m["kind"] === "video_link" || typeof ref !== "string" || ref === "" || onVideoService(ref)) continue;
    const got = await port.bytes(fileContentPath(ref)).catch(() => null);
    if (got !== null && got.bytes.length > 0) bytes.set(String(m["id"]), got.bytes);
  }
  return exportZip(src, at, bytes);
}

export async function loadCourseSource(port: StaffPort, courseId: unknown): Promise<CourseSource> {
  const [courses, modules, lessons, media, prerequisites, rubrics, assignments] = await Promise.all(["courses", "modules", "lessons", "lesson_media", "lesson_prerequisites", "rubrics", "assignments"].map((r) => port.rows(r)));
  const course = courses!.find((c) => str(c["id"]) === str(courseId));
  if (course === undefined) throw new Error(`no course ${str(courseId)}`);
  // The quizzes' questions, from Forms as this person reads them (its published copy; never the key, LA34).
  const forms = port.addOns().includes("forms") && port.me().can("forms/forms", "read") ? await port.rows("forms/forms").catch(() => [] as Row[]) : [];
  return { course, modules: of(modules!, courseId), lessons: of(lessons!, courseId), media: of(media!, courseId), prerequisites: of(prerequisites!, courseId), rubrics: of(rubrics!, courseId), assignments: of(assignments!, courseId), forms };
}

/**
 * An imported quiz's questions back in Forms (a Forms manager may make one): a draft quiz, which the school keys and
 * publishes in Forms' builder. Undefined for somebody who may not, whose import names the quiz as waiting.
 */
export function quizWriter(port: StaffPort): ((copy: QuizCopy, slug: string) => Promise<string | null>) | undefined {
  if (!port.addOns().includes("forms") || !port.me().can("forms/forms", "create")) return undefined;
  return async (copy, slug) => {
    const made = await port.create("forms/forms", { name: copy.name, slug: `${slug}-${Math.random().toString(36).slice(2, 8)}`, kind: "quiz", definition: copy.definition, settings: {}, updated_at: new Date().toISOString() });
    return made["id"] === undefined ? null : str(made["id"]);
  };
}

/** The file name of an export: the title, plain, and the day. */
export const exportName = (title: string, at: string) => `${title.normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase().slice(0, 60) || "course"}-${at.slice(0, 10)}.zip`;

export function problemWords(p: ImportProblem, t: T) {
  return t(`io.p.${p}`);
}

/** What the import's report says, line by line. */
export function reportLines(plan: ImportPlan, t: T): string[] {
  const r = plan.report;
  const out = [t("io.r.made", { lessons: plan.lessons.length, modules: plan.modules.length, assignments: plan.assignments.length })];
  if (r.html + r.links + r.images + r.droppedLinks > 0) out.push(t("io.r.cleaned", { n: r.html + r.links + r.images + r.droppedLinks }));
  for (const w of r.waiting) out.push(t(w.what === "questions" ? "io.r.noQuestions" : "io.r.noFile", { title: w.title }));
  return out;
}

export function CourseIO({ port, courseId, now }: { port: StaffPort; courseId: unknown; now?: string }) {
  const { t } = useI18n();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [report, setReport] = useState<{ title: string; lines: string[] } | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  if (!canMove(port)) return <Note icon="lock">{t("io.notYours")}</Note>;
  const at = () => now ?? new Date().toISOString();
  const doExport = () => {
    setBusy(true);
    setProblem(null);
    loadCourseSource(port, courseId)
      .then(async (src) => {
        const bytes = await courseZip(port, src, at());
        const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = exportName(str(src.course["title"]), at());
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        say(t("io.exported"));
      })
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  const doImport = (file: File) => {
    setBusy(true);
    setProblem(null);
    setReport(null);
    file
      .arrayBuffer()
      .then(async (buf) => {
        const plan = planImport(new Uint8Array(buf));
        if (typeof plan === "string") throw new Error(problemWords(plan, t));
        const course = await writeImport({ create: (ref, values) => port.create(ref, values), upload: (blob, target) => port.upload(blob, target), quiz: quizWriter(port) }, plan, t("io.suffix"));
        setReport({ title: str(course["title"]), lines: reportLines(plan, t) });
        say(t("io.imported"));
      })
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  return (
    <section className="col" style={{ gap: 12 }} aria-labelledby={`${id}-h`}>
      <h3 className="h3" id={`${id}-h`}>
        {t("io.title")}
      </h3>
      <p className="sub">{t("io.sub")}</p>
      <div className="row">
        <Btn small icon="download" disabled={busy} onClick={doExport}>
          {t("io.export")}
        </Btn>
        <Btn small icon="upload" disabled={busy} onClick={() => pick.current?.click()}>
          {t("io.import")}
        </Btn>
        <input
          ref={pick}
          type="file"
          accept=".zip,application/zip"
          hidden
          aria-label={t("io.import")}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f !== undefined) doImport(f);
          }}
        />
      </div>
      <p className="tiny">{t("io.importHelp")}</p>
      {report !== null ? (
        <Note tone="t-pos" icon="circle-check">
          <b>{t("io.made", { title: report.title })}</b>
          {report.lines.map((l) => (
            <span key={l} style={{ display: "block" }}>
              {l}
            </span>
          ))}
        </Note>
      ) : null}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </section>
  );
}
