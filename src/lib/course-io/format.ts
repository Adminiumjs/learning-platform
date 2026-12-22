/**
 * Course export and import (plan 92 §4.6; comp P3 E2s "Export and import": "A zip with the outline, lessons, quizzes
 * and files. No students, no answers."). One zip, `course.json` inside: the course's own settings, its modules,
 * lessons, lesson links and prerequisites, rubrics and assignments, by keys of their own (never the school's ids).
 *
 *   - Nothing of a student: no enrolments, progress, attempts, submissions, grades, certificates, posts or reviews;
 *     no staff, no offers, no prices. A course moved to another school is sold there on its own terms.
 *   - An import makes a NEW draft course and never touches one that exists; its text is re-sanitised (D47).
 *   - Files: a lesson's uploaded video, audio, captions or handout travel in the zip under `files/`, read through the
 *     staff session and sent again on import (LA33). A file whose bytes could not be read is listed under `waiting`.
 *   - A quiz travels with its questions as Forms published them (Forms 1.0.52 lets an app's role read them, LA34),
 *     never its answer key, pass mark or pools: Adminium keeps those apart and nothing exports them. Imported, the
 *     questions come back as a draft quiz in Forms, which the school keys and publishes there. A quiz whose form this
 *     person cannot read is named under `waiting`.
 */
import { onVideoService } from "../lesson.ts";
import { sanitiseMarkdown } from "./sanitise.ts";
import { readZip, writeZip, ZipError } from "./zip.ts";

export const FORMAT = "adminium-learning-platform/course";
export const VERSION = 1;

type Row = Record<string, unknown>;

/** The course's own settings an export carries: what it is and how it teaches; never who sells or owns it. */
export const COURSE_FIELDS = ["title", "subtitle", "description", "level", "subject", "icon", "kind", "drip_days", "certificate_needs_check", "certificate_on", "certificate_months", "grade_scale", "pass_mark", "records_sessions"] as const;
const MODULE_FIELDS = ["title", "position", "summary"] as const;
const LESSON_FIELDS = ["title", "position", "kind", "body", "minutes", "preview", "needs_check"] as const;
const RUBRIC_FIELDS = ["title", "criteria"] as const;
const ASSIGNMENT_FIELDS = ["kind", "title", "instructions", "points", "attempts", "minutes", "pool_draw", "reveal", "peer_count", "late_allowed"] as const;

export interface CourseSource {
  course: Row;
  modules: Row[];
  lessons: Row[];
  media: Row[];
  prerequisites: Row[];
  rubrics: Row[];
  assignments: Row[];
  /** The Forms rows the course's quizzes name, as this person reads them (Forms 1.0.52: their published questions). */
  forms?: Row[];
}

/** A quiz's questions as Forms published them: its name and definition, never the key. */
export interface QuizCopy {
  name: string;
  definition: Row;
}

export interface CourseFile {
  format: typeof FORMAT;
  version: number;
  exportedAt: string;
  course: Row;
  modules: (Row & { key: string })[];
  lessons: (Row & { key: string; module: string | null; links: { kind: string; link: string; position: number }[]; needs: string[]; files?: LessonFile[] })[];
  rubrics: (Row & { key: string })[];
  assignments: (Row & { lesson: string | null; rubric: string | null; quiz?: QuizCopy })[];
  /** What this export could not carry, and why. */
  waiting: { what: "questions" | "file"; title: string; ask: "CR-FORMS" | "LA33" }[];
}

/** A lesson's uploaded file in the zip (LA33): its place under `files/` and the lesson media row it makes again. */
export interface LessonFile {
  path: string;
  name: string;
  kind: "video" | "audio" | "captions" | "file";
  captions_language: string | null;
  seconds: number | null;
  position: number;
}
const FILE_KINDS = ["video", "audio", "captions", "file"] as const;

/** Where a file column's ref is read from through the staff session: its content route. */
export function fileContentPath(ref: string): string {
  const inUrl = /\/api\/v1\/files\/([^/?#]+)\/content/.exec(ref);
  return `/api/v1/files/${encodeURIComponent(inUrl?.[1] ?? ref)}/content`;
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
/** A json column, as an engine answers it: an object, or its text. */
const jsonOf = (v: unknown): unknown => {
  if (typeof v !== "string") return v ?? null;
  try {
    return JSON.parse(v) as unknown;
  } catch {
    return null;
  }
};
const pick = <K extends string>(r: Row, keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, r[k] ?? null])) as Record<K, unknown>;
const byPos = (a: Row, b: Row) => Number(a["position"] ?? 0) - Number(b["position"] ?? 0) || Number(a["id"]) - Number(b["id"]);

export function courseFile(src: CourseSource, at: string): CourseFile {
  const modules = [...src.modules].sort(byPos);
  const lessons = [...src.lessons].sort(byPos);
  const mKey = new Map(modules.map((m, i) => [str(m["id"]), `m${i + 1}`]));
  const lKey = new Map(lessons.map((l, i) => [str(l["id"]), `l${i + 1}`]));
  const rKey = new Map(src.rubrics.map((r, i) => [str(r["id"]), `r${i + 1}`]));
  const waiting: CourseFile["waiting"] = [];
  const out: CourseFile = {
    format: FORMAT,
    version: VERSION,
    exportedAt: at,
    course: pick(src.course, COURSE_FIELDS),
    modules: modules.map((m) => ({ key: mKey.get(str(m["id"]))!, ...pick(m, MODULE_FIELDS) })),
    lessons: lessons.map((l) => {
      const media = src.media.filter((x) => str(x["lesson_id"]) === str(l["id"])).sort(byPos);
      const key = lKey.get(str(l["id"]))!;
      const files: LessonFile[] = media
        .filter((x) => x["kind"] !== "video_link" && str(x["file"]) !== "")
        .map((x, i) => {
          // A film on the video service has no file name of its own.
          const name = (str(x["name"]) || (onVideoService(x["file"]) ? "video" : str(x["file"]).split("/").pop()) || `file-${String(i + 1)}`).replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 80);
          return { path: `files/${key}-${String(i + 1)}-${name}`, name, kind: oneOf(x["kind"], FILE_KINDS, "file"), captions_language: str(x["captions_language"]) || null, seconds: typeof x["seconds"] === "number" ? x["seconds"] : null, position: Number(x["position"] ?? i + 1) };
        });
      return {
        files,
        key: lKey.get(str(l["id"]))!,
        module: l["module_id"] === null || l["module_id"] === undefined ? null : (mKey.get(str(l["module_id"])) ?? null),
        ...pick(l, LESSON_FIELDS),
        links: media.filter((x) => x["kind"] === "video_link" && str(x["link"]) !== "").map((x) => ({ kind: "video_link", link: str(x["link"]), position: Number(x["position"] ?? 1) })),
        needs: src.prerequisites.filter((p) => str(p["lesson_id"]) === str(l["id"])).map((p) => lKey.get(str(p["needs_lesson_id"]))).filter((k): k is string => k !== undefined),
      };
    }),
    rubrics: src.rubrics.map((r) => ({ key: rKey.get(str(r["id"]))!, ...pick(r, RUBRIC_FIELDS) })),
    assignments: [...src.assignments]
      .sort((a, b) => Number(a["id"]) - Number(b["id"]))
      .map((a) => {
        let quiz: QuizCopy | undefined;
        if (a["kind"] === "quiz" && a["form_id"] !== null && a["form_id"] !== undefined) {
          const form = (src.forms ?? []).find((f) => str(f["id"]).toLowerCase() === str(a["form_id"]).toLowerCase());
          const published = jsonOf(form?.["published"]) as { definition?: unknown } | null;
          const definition = published?.definition ?? jsonOf(form?.["definition"]);
          if (form !== undefined && definition !== null && typeof definition === "object") quiz = { name: str(form["name"]) || str(a["title"]), definition: definition as Row };
          else waiting.push({ what: "questions", title: str(a["title"]), ask: "CR-FORMS" });
        }
        return {
          ...pick(a, ASSIGNMENT_FIELDS),
          lesson: a["lesson_id"] === null || a["lesson_id"] === undefined ? null : (lKey.get(str(a["lesson_id"])) ?? null),
          rubric: a["rubric_id"] === null || a["rubric_id"] === undefined ? null : (rKey.get(str(a["rubric_id"])) ?? null),
          ...(quiz === undefined ? {} : { quiz }),
        };
      }),
    waiting,
  };
  return out;
}

const enc = new TextEncoder();

/**
 * The zip: `course.json`, a README, and each lesson file whose bytes were read (`bytes`, by the media row's id). A
 * file whose bytes are missing is listed under `waiting` and left out.
 */
export function exportZip(src: CourseSource, at: string, bytes: ReadonlyMap<string, Uint8Array> = new Map()): Uint8Array {
  const file = courseFile(src, at);
  const entries: { name: string; bytes: Uint8Array }[] = [];
  // `courseFile` keeps the lessons in this order: the i-th shaped lesson is the i-th row.
  for (const [i, lesson] of [...src.lessons].sort(byPos).entries()) {
    const shaped = file.lessons[i];
    if (shaped === undefined) continue;
    const media = src.media.filter((x) => str(x["lesson_id"]) === str(lesson["id"]) && x["kind"] !== "video_link" && str(x["file"]) !== "").sort(byPos);
    shaped.files = (shaped.files ?? []).filter((f, i) => {
      const got = bytes.get(str(media[i]?.["id"]));
      if (got === undefined) {
        file.waiting.push({ what: "file", title: `${str(lesson["title"])}: ${f.name}`, ask: "LA33" });
        return false;
      }
      entries.push({ name: f.path, bytes: got });
      return true;
    });
  }
  const readme = `${str(src.course["title"])}\n\nA course exported from a Learning Platform school on ${at.slice(0, 10)}.\nOutline, lessons, rubrics and assignments. No students, no answers.\n${file.waiting.length > 0 ? `\nNot carried yet:\n${file.waiting.map((w) => `- ${w.title}`).join("\n")}\n` : ""}`;
  return writeZip(
    [
      { name: "course.json", bytes: enc.encode(JSON.stringify(file, null, 2)) },
      { name: "README.txt", bytes: enc.encode(readme) },
      ...entries,
    ],
    new Date(at),
  );
}

export type ImportProblem = "not_a_zip" | "no_course" | "other_format" | "newer_version" | "broken";

export interface ImportPlan {
  course: Row;
  modules: { key: string; row: Row }[];
  lessons: { key: string; module: string | null; row: Row; links: string[]; needs: string[]; files: (LessonFile & { bytes: Uint8Array })[] }[];
  rubrics: { key: string; row: Row }[];
  assignments: { lesson: string | null; rubric: string | null; row: Row; quiz?: QuizCopy }[];
  /** What the import took out or could not bring, for the report. */
  report: { html: number; links: number; images: number; waiting: CourseFile["waiting"]; droppedLinks: number };
}

const asText = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : null);
const asInt = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const asNum = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 100) / 100 : null);
const asBool = (v: unknown) => v === true;
const oneOf = <T extends string>(v: unknown, all: readonly T[], fallback: T): T => (all.includes(v as T) ? (v as T) : fallback);
const httpsLink = (v: unknown) => typeof v === "string" && v.length <= 500 && /^https:\/\/[^\s/@]+\.[^\s@]+$/i.test(v);

/** Read and check a zip; every field re-read by its own rule, the markdown re-sanitised (D47). */
export function planImport(bytes: Uint8Array): ImportPlan | ImportProblem {
  let entries;
  try {
    entries = readZip(bytes);
  } catch (e) {
    return e instanceof ZipError ? "not_a_zip" : "broken";
  }
  const json = entries.find((e) => e.name === "course.json");
  if (json === undefined) return "no_course";
  let f: Partial<CourseFile>;
  try {
    f = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json.bytes)) as Partial<CourseFile>;
  } catch {
    return "broken";
  }
  if (f.format !== FORMAT) return "other_format";
  if (typeof f.version !== "number" || f.version > VERSION) return "newer_version";
  if (typeof f.course !== "object" || f.course === null || !Array.isArray(f.modules) || !Array.isArray(f.lessons) || !Array.isArray(f.rubrics) || !Array.isArray(f.assignments)) return "broken";
  const report: ImportPlan["report"] = { html: 0, links: 0, images: 0, waiting: Array.isArray(f.waiting) ? f.waiting.filter((w) => typeof w?.title === "string").map((w) => ({ what: w.what === "questions" ? "questions" : "file", title: w.title.slice(0, 200), ask: w.ask === "CR-FORMS" ? "CR-FORMS" : "LA33" })) : [], droppedLinks: 0 };
  const md = (v: unknown, max: number) => {
    if (typeof v !== "string") return null;
    const s = sanitiseMarkdown(v, max);
    report.html += s.removed.html;
    report.links += s.removed.links;
    report.images += s.removed.images;
    return s.text;
  };
  const c = f.course;
  const title = asText(c["title"], 140)?.trim();
  if (!title) return "broken";
  const course: Row = {
    title,
    subtitle: asText(c["subtitle"], 200),
    description: md(c["description"], 20000),
    level: asText(c["level"], 20),
    subject: asText(c["subject"], 60),
    icon: asText(c["icon"], 40),
    kind: oneOf(c["kind"], ["recorded", "live_online", "in_person", "mixed"], "recorded"),
    drip_days: asInt(c["drip_days"], 1, 365),
    certificate_needs_check: asBool(c["certificate_needs_check"]),
    certificate_on: c["certificate_on"] !== false,
    certificate_months: asInt(c["certificate_months"], 1, 120),
    grade_scale: oneOf(c["grade_scale"], ["percent", "twenty", "letters"], "percent"),
    pass_mark: asNum(c["pass_mark"], 0, 100),
    records_sessions: asBool(c["records_sessions"]),
  };
  const key = (v: unknown) => (typeof v === "string" && /^[a-z]\d{1,4}$/.test(v) ? v : null);
  const modules = f.modules.slice(0, 200).flatMap((m) => {
    const k = key(m["key"]);
    const t = asText(m["title"], 140)?.trim();
    return k === null || !t ? [] : [{ key: k, row: { title: t, position: asInt(m["position"], 0, 10000) ?? 1, summary: md(m["summary"], 2000) } }];
  });
  const moduleKeys = new Set(modules.map((m) => m.key));
  const lessons = f.lessons.slice(0, 2000).flatMap((l) => {
    const k = key(l["key"]);
    const t = asText(l["title"], 140)?.trim();
    if (k === null || !t) return [];
    const links = (Array.isArray(l.links) ? l.links : []).map((x) => x?.link);
    const ok = links.filter(httpsLink) as string[];
    report.droppedLinks += links.length - ok.length;
    const mod = key(l.module);
    // Files the zip carries, each by its own entry: a path outside `files/` or with no bytes is not brought.
    const files = (Array.isArray(l.files) ? l.files : []).slice(0, 20).flatMap((x) => {
      const path = typeof x?.path === "string" && /^files\/[A-Za-z0-9._-]{1,120}$/.test(x.path) ? x.path : null;
      const entry = path === null ? undefined : entries.find((e) => e.name === path);
      if (entry === undefined) return [];
      return [{ path: path!, name: asText(x.name, 80) ?? "file", kind: oneOf(x.kind, FILE_KINDS, "file"), captions_language: asText(x.captions_language, 16), seconds: asInt(x.seconds, 0, 86400), position: asInt(x.position, 0, 10000) ?? 1, bytes: entry.bytes }];
    });
    return [
      {
        key: k,
        module: mod !== null && moduleKeys.has(mod) ? mod : null,
        row: { title: t, position: asInt(l["position"], 0, 10000) ?? 1, kind: oneOf(l["kind"], ["video", "text", "live", "quiz", "assignment", "file", "link"], "text"), body: md(l["body"], 50000), minutes: asInt(l["minutes"], 0, 10000), preview: asBool(l["preview"]), needs_check: asBool(l["needs_check"]) },
        links: ok,
        needs: (Array.isArray(l.needs) ? l.needs : []).map(key).filter((x): x is string => x !== null),
        files,
      },
    ];
  });
  const lessonKeys = new Set(lessons.map((l) => l.key));
  for (const l of lessons) l.needs = l.needs.filter((n) => lessonKeys.has(n) && n !== l.key);
  const rubrics = f.rubrics.slice(0, 200).flatMap((r) => {
    const k = key(r["key"]);
    const t = asText(r["title"], 140)?.trim();
    const criteria = Array.isArray(r["criteria"])
      ? (r["criteria"] as unknown[]).slice(0, 50).flatMap((cr) => {
          const c2 = cr as { name?: unknown; levels?: unknown };
          const name = asText(c2.name, 200);
          if (!name || !Array.isArray(c2.levels)) return [];
          return [{ name, levels: (c2.levels as { label?: unknown; points?: unknown }[]).slice(0, 20).flatMap((lv) => (asText(lv?.label, 200) !== null && asNum(lv?.points, 0, 10000) !== null ? [{ label: asText(lv.label, 200)!, points: asNum(lv.points, 0, 10000)! }] : [])) }];
        })
      : [];
    return k === null || !t ? [] : [{ key: k, row: { title: t, criteria } }];
  });
  const rubricKeys = new Set(rubrics.map((r) => r.key));
  const assignments = f.assignments.slice(0, 2000).flatMap((a) => {
    const t = asText(a["title"], 140)?.trim();
    if (!t) return [];
    const lesson = key(a.lesson);
    const rubric = key(a.rubric);
    // A quiz's questions as they were published: a Forms definition (kind quiz, its questions), at most 200 questions.
    const q = (a as { quiz?: { name?: unknown; definition?: unknown } }).quiz;
    const def = q?.definition as { kind?: unknown; questions?: unknown } | undefined;
    const quiz = q !== undefined && def !== undefined && def !== null && typeof def === "object" && def.kind === "quiz" && Array.isArray(def.questions) && def.questions.length <= 200 ? { name: asText(q.name, 140) ?? t, definition: def as Row } : undefined;
    return [
      {
        ...(quiz === undefined ? {} : { quiz }),
        lesson: lesson !== null && lessonKeys.has(lesson) ? lesson : null,
        rubric: rubric !== null && rubricKeys.has(rubric) ? rubric : null,
        row: { kind: oneOf(a["kind"], ["quiz", "work", "peer"], "work"), title: t, instructions: md(a["instructions"], 20000), points: asNum(a["points"], 0, 10000), attempts: asInt(a["attempts"], 1, 100) ?? 1, minutes: asInt(a["minutes"], 1, 1440), pool_draw: asInt(a["pool_draw"], 1, 500), reveal: oneOf(a["reveal"], ["after_close", "after_hand_in", "never"], "after_close"), peer_count: asInt(a["peer_count"], 1, 5), late_allowed: asBool(a["late_allowed"]) },
      },
    ];
  });
  return { course, modules, lessons, rubrics, assignments, report };
}

export interface Writer {
  create(ref: string, values: Row): Promise<Row>;
  /** Make a draft quiz in Forms with these questions (a Forms manager may); answers its key, or null where not allowed. */
  quiz?(copy: QuizCopy, slug: string): Promise<string | null>;
  /** Send a file for a file column (LA33); answers the ref the row holds. */
  upload?(file: Blob, target: { table: string; column: string; filename: string }): Promise<string>;
}

/** Write a plan as a NEW draft course, made by the school; answers the new course. */
export async function writeImport(w: Writer, plan: ImportPlan, suffix: string): Promise<Row> {
  const course = await w.create("courses", { ...plan.course, title: `${str(plan.course["title"])}${suffix}`.slice(0, 140), state: "draft", owner: "school", open: false, free_signup: false });
  const cid = course["id"];
  const mIds = new Map<string, unknown>();
  for (const m of plan.modules) mIds.set(m.key, (await w.create("modules", { ...m.row, course_id: cid }))["id"]);
  const lIds = new Map<string, unknown>();
  for (const l of plan.lessons) {
    const row = await w.create("lessons", { ...l.row, course_id: cid, module_id: l.module === null ? null : (mIds.get(l.module) ?? null) });
    lIds.set(l.key, row["id"]);
    let pos = 1;
    for (const link of l.links) await w.create("lesson_media", { lesson_id: row["id"], course_id: cid, kind: "video_link", link, position: pos++ });
    for (const f of l.files) {
      if (w.upload === undefined) continue;
      const ref = await w.upload(new Blob([f.bytes as BlobPart]), { table: "lesson_media", column: "file", filename: f.name });
      await w.create("lesson_media", { lesson_id: row["id"], course_id: cid, kind: f.kind, file: ref, captions_language: f.captions_language, seconds: f.seconds, position: pos++ });
    }
  }
  for (const l of plan.lessons) for (const n of l.needs) await w.create("lesson_prerequisites", { course_id: cid, lesson_id: lIds.get(l.key), needs_lesson_id: lIds.get(n) });
  const rIds = new Map<string, unknown>();
  for (const r of plan.rubrics) rIds.set(r.key, (await w.create("rubrics", { ...r.row, course_id: cid }))["id"]);
  for (const [i, a] of plan.assignments.entries()) {
    // A quiz's questions back in Forms as a draft (the school keys and publishes it there), linked to the new quiz.
    const form = a.quiz === undefined || w.quiz === undefined ? null : await w.quiz(a.quiz, `${str(course["id"])}-quiz-${String(i + 1)}`).catch(() => null);
    await w.create("assignments", { ...a.row, course_id: cid, lesson_id: a.lesson === null ? null : (lIds.get(a.lesson) ?? null), rubric_id: a.rubric === null ? null : (rIds.get(a.rubric) ?? null), ...(form === null ? {} : { form_id: form }) });
    if (a.quiz !== undefined && form === null) plan.report.waiting.push({ what: "questions", title: str(a.row["title"]), ask: "CR-FORMS" });
  }
  return course;
}
