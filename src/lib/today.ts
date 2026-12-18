/**
 * E1 Today, the rule (plan 92 §5 E1; comp P3 E1 and E1r, `designs/plan-92/build/p3.mjs:16–27`): what needs a member of
 * staff now, and this week's classes, from the rows their role reaches. Pure: the screen, the tests and the contract
 * read the same answer.
 *
 *   - **to grade**: work handed in and not yet marked (`submissions` `handed_in`), and quiz attempts whose essay waits
 *     for a mark (`attempts.essay_waiting`), oldest first;
 *   - **unanswered questions**: a student's question on a lesson or in the class discussion (a post with no parent, not
 *     in a study room, not hidden), with no answer stamped;
 *   - **reports**: reports on posts still open (D18); not an assistant's (E1r: "Reports and extensions go to …");
 *   - **extension requests**: asked and not decided; not an assistant's.
 *
 * Reach: a teacher's and an assistant's rows are their own courses' and classes' (the engine cuts them on a live
 * install; the sample keeps every row, so the rule cuts them here too, the same way: `course_staff`, `class_staff` and a
 * course's instructor). The head and the owner see every course.
 */
import { addDays, dayIn } from "../staff/format.ts";
import type { StaffRole } from "../staff/nav.ts";

type Row = Record<string, unknown>;

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const same = (a: unknown, b: unknown) => str(a) === str(b) && str(a) !== "";
const empty = (v: unknown) => v === null || v === undefined || v === "";

export interface TodayData {
  staff: Row[];
  courseStaff: Row[];
  classStaff: Row[];
  courses: Row[];
  classes: Row[];
  classMembers: Row[];
  terms: Row[];
  modules: Row[];
  lessons: Row[];
  classReleases: Row[];
  sessions: Row[];
  assignments: Row[];
  submissions: Row[];
  attempts: Row[];
  posts: Row[];
  reports: Row[];
  extensions: Row[];
  /** Students' names; empty for a role that reads none (an open-teaching instructor, D50). */
  people: Row[];
}

/** The refs E1 reads, in `TodayData`'s order; a role that may not read one gets none of it. */
export const TODAY_REFS = [
  "staff",
  "course_staff",
  "class_staff",
  "courses",
  "classes",
  "class_members",
  "terms",
  "modules",
  "lessons",
  "class_releases",
  "sessions",
  "assignments",
  "submissions",
  "attempts",
  "posts",
  "reports",
  "extensions",
  "people",
] as const;

export interface Who {
  id: string | null;
  role: StaffRole | null;
}

const everything = (who: Who) => who.role === "head" || who.role === "owner";

/** The staff rows of the signed-in person (`staff.user_id`). */
export function staffIdsOf(d: Pick<TodayData, "staff">, who: Who): Set<string> {
  return new Set(d.staff.filter((s) => same(s["user_id"], who.id)).map((s) => str(s["id"])));
}

/** The courses a person keeps: listed on it, its instructor, or teaching one of its classes; the head's and the owner's: all. */
export function ownCourses(d: Pick<TodayData, "staff" | "courseStaff" | "classStaff" | "courses" | "classes">, who: Who): Row[] {
  if (everything(who)) return d.courses;
  // A role that reads no staff rows (an open-teaching instructor) reads only its own courses: Adminium cut them.
  if (d.staff.length === 0) return d.courses;
  const mine = staffIdsOf(d, who);
  const viaClass = new Set(d.classStaff.filter((x) => mine.has(str(x["staff_id"]))).map((x) => str(d.classes.find((c) => same(c["id"], x["class_id"]))?.["course_id"])));
  return d.courses.filter(
    (c) => d.courseStaff.some((x) => same(x["course_id"], c["id"]) && mine.has(str(x["staff_id"]))) || mine.has(str(c["instructor_id"])) || viaClass.has(str(c["id"])),
  );
}

/** The classes a person teaches or assists in (`class_staff`), or every class of a course they keep; all for the head. */
export function ownClasses(d: Pick<TodayData, "staff" | "courseStaff" | "classStaff" | "courses" | "classes">, who: Who): Row[] {
  if (everything(who)) return d.classes;
  const mine = staffIdsOf(d, who);
  const listed = d.classes.filter((c) => d.classStaff.some((x) => same(x["class_id"], c["id"]) && mine.has(str(x["staff_id"]))));
  if (who.role === "assistant") return listed;
  const courses = new Set(ownCourses(d, who).map((c) => str(c["id"])));
  return d.classes.filter((c) => listed.includes(c) || courses.has(str(c["course_id"])));
}

/** What the picker narrows to: every class (and course) of the person, one class, or one course with no class. */
export type Scope = { kind: "all" } | { kind: "class"; id: string } | { kind: "course"; id: string };

/** The picker's choices: each class "B1 Evenings — Term 1"; a course with no class by its title (Kofi's "Pronunciation Lab"). */
export function scopesFor(d: TodayData, who: Who): { key: string; scope: Scope; label: string }[] {
  const classes = ownClasses(d, who);
  const withClass = new Set(classes.map((c) => str(c["course_id"])));
  const out = classes
    .map((c) => {
      const term = d.terms.find((x) => same(x["id"], c["term_id"]));
      const course = d.courses.find((x) => same(x["id"], c["course_id"]));
      // The comps name a class by its course's title when the class is the course's own term ("B1 Evenings — Term 1").
      const label = term === undefined ? str(c["name"]) : str(course?.["title"]).startsWith(str(c["name"])) ? str(course?.["title"]) : `${str(c["name"])} — ${str(term["name"])}`;
      return { key: `class:${str(c["id"])}`, scope: { kind: "class", id: str(c["id"]) } as Scope, label };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  const loose = ownCourses(d, who)
    .filter((c) => !withClass.has(str(c["id"])))
    .map((c) => ({ key: `course:${str(c["id"])}`, scope: { kind: "course", id: str(c["id"]) } as Scope, label: str(c["title"]) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return [...out, ...loose];
}

/** The courses and classes a scope covers. */
function covered(d: TodayData, who: Who, scope: Scope): { courses: Set<string>; classes: Set<string> } {
  const classes = ownClasses(d, who);
  if (scope.kind === "class") {
    const c = classes.find((x) => same(x["id"], scope.id));
    return { courses: new Set(c === undefined ? [] : [str(c["course_id"])]), classes: new Set(c === undefined ? [] : [scope.id]) };
  }
  if (scope.kind === "course") return { courses: new Set([scope.id]), classes: new Set(classes.filter((c) => same(c["course_id"], scope.id)).map((c) => str(c["id"]))) };
  // An assistant's courses are those of their classes only.
  const courses = who.role === "assistant" ? new Set(classes.map((c) => str(c["course_id"]))) : new Set(ownCourses(d, who).map((c) => str(c["id"])));
  return { courses, classes: new Set(classes.map((c) => str(c["id"]))) };
}

export type NeedKind = "grade" | "questions" | "reports" | "extensions";

export interface Need {
  kind: NeedKind;
  count: number;
  /** The line under it: who first, by name (or how many students, for a role that reads no names). */
  first: { name: string | null; what: string; at: string | null } | null;
  names: string[];
  /** Extension requests: the work and the day asked for. */
  until: string | null;
}

export interface Today {
  needs: Need[];
  total: number;
  week: { session: Row; className: string; recorded: boolean; students: number; today: boolean }[];
  /** The next lessons to open for a class in scope: the module's title and when (the later of its release and its own date). */
  next: { module: string; at: string } | null;
  /** "week 5 of 14" of the term today falls in, or null. */
  termWeek: { n: number; of: number } | null;
}

const byAt = (col: string) => (a: Row, b: Row) => str(a[col]).localeCompare(str(b[col]));

/** Monday of the week a day falls in. */
export function weekStart(day: string): string {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  return addDays(day, -((dow + 6) % 7));
}

export function todayFor(d: TodayData, who: Who, scope: Scope, today: string, now: string, zone: string): Today {
  const { courses, classes } = covered(d, who, scope);
  const inScope = (r: Row) => courses.has(str(r["course_id"]));
  const nameOf = (personId: unknown) => {
    const p = d.people.find((x) => same(x["id"], personId));
    return p === undefined ? null : str(p["name"]);
  };
  const assistant = who.role === "assistant";
  const instructor = who.role === "instructor";

  // To grade: an essay waiting in a scored attempt, and work handed in, oldest first.
  const essays = d.attempts.filter((a) => inScope(a) && a["essay_waiting"] === true && a["state"] !== "void" && a["state"] !== "graded");
  const work = d.submissions.filter((s) => inScope(s) && s["state"] === "handed_in");
  const grade = [
    ...essays.map((a) => ({ at: str(a["handed_in_at"]), person: a["person_id"], assignment: a["assignment_id"], essay: true })),
    ...work.map((s) => ({ at: str(s["handed_in_at"]), person: s["person_id"], assignment: s["assignment_id"], essay: false })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const titleOf = (id: unknown) => str(d.assignments.find((x) => same(x["id"], id))?.["title"]);
  const gradeWhat = (g: { assignment: unknown; essay: boolean }) => (g.essay ? `${titleOf(g.assignment)} · essay` : titleOf(g.assignment));

  // Unanswered: a student's question on a lesson or in the class discussion, none in a study room.
  const questions = d.posts
    .filter((p) => inScope(p) && empty(p["parent_id"]) && empty(p["room_id"]) && !empty(p["person_id"]) && p["hidden"] !== true && empty(p["answered_at"]))
    .sort(byAt("created_at"));
  const reports = assistant ? [] : d.reports.filter((r) => r["state"] === "open" && d.posts.some((p) => same(p["id"], r["post_id"]) && inScope(p))).sort(byAt("created_at"));
  const extensions = assistant || instructor ? [] : d.extensions.filter((x) => x["state"] === "asked" && d.assignments.some((a) => same(a["id"], x["assignment_id"]) && inScope(a))).sort(byAt("created_at"));

  const needs: Need[] = [];
  if (grade.length > 0) {
    const g = grade[0]!;
    needs.push({ kind: "grade", count: grade.length, first: { name: nameOf(g.person), what: gradeWhat(g), at: g.at === "" ? null : g.at }, names: [], until: null });
  }
  if (questions.length > 0) {
    needs.push({ kind: "questions", count: questions.length, first: null, names: questions.map((q) => nameOf(q["person_id"])).filter((n): n is string => n !== null), until: null });
  }
  if (reports.length > 0) {
    const post = d.posts.find((p) => same(p["id"], reports[0]!["post_id"]));
    const lesson = d.lessons.find((l) => same(l["id"], post?.["lesson_id"]));
    needs.push({ kind: "reports", count: reports.length, first: { name: null, what: lesson === undefined ? "" : str(lesson["title"]), at: null }, names: [], until: null });
  }
  if (extensions.length > 0) {
    const x = extensions[0]!;
    needs.push({ kind: "extensions", count: extensions.length, first: { name: nameOf(x["person_id"]), what: titleOf(x["assignment_id"]), at: null }, names: [], until: str(x["until"]) });
  }

  // This week's classes, from today on: each session of a class in scope, Monday to Sunday on the school's calendar.
  const end = addDays(weekStart(today), 6);
  const week = d.sessions
    .filter((s) => classes.has(str(s["class_id"])) && s["state"] !== "cancelled")
    .filter((s) => {
      const day = dayIn(str(s["starts_at"]), zone);
      return day >= today && day <= end;
    })
    .sort(byAt("starts_at"))
    .map((s) => {
      const cls = d.classes.find((c) => same(c["id"], s["class_id"]));
      const students = d.classMembers.filter((m) => same(m["class_id"], s["class_id"]) && empty(m["left_on"])).length;
      return { session: s, className: str(cls?.["name"]), recorded: s["recorded"] === true, students, today: dayIn(str(s["starts_at"]), zone) === today };
    });

  // The next lessons to open for a class in scope: a lesson opens for a class at the later of the class's release and
  // its own date (the gate reads both, `manifest/gates.ts`).
  let next: Today["next"] = null;
  for (const r of d.classReleases) {
    if (!classes.has(str(r["class_id"]))) continue;
    const lesson = d.lessons.find((l) => same(l["id"], r["lesson_id"]));
    if (lesson === undefined) continue;
    const at = [str(r["opens_at"]), str(lesson["opens_at"])].filter((v) => v !== "").sort().pop() ?? "";
    if (at === "" || at <= now) continue;
    if (next === null || at < next.at) {
      const module = d.modules.find((m) => same(m["id"], lesson["module_id"]));
      next = { module: str(module?.["title"] ?? lesson["title"]).split(" · ")[0]!, at };
    }
  }

  const term = d.terms.find((x) => str(x["starts_on"]) <= today && str(x["ends_on"]) >= today);
  const termWeek =
    term === undefined
      ? null
      : {
          n: Math.floor((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${str(term["starts_on"])}T12:00:00Z`)) / 86_400_000 / 7) + 1,
          of: Math.ceil((Math.round((Date.parse(`${str(term["ends_on"])}T12:00:00Z`) - Date.parse(`${str(term["starts_on"])}T12:00:00Z`)) / 86_400_000) + 1) / 7),
        };

  return { needs, total: needs.reduce((n, x) => n + x.count, 0), week, next, termWeek };
}

/** The teachers of an assistant's classes, by name: where reports and extensions go (E1r). */
export function teachersOf(d: TodayData, who: Who): string[] {
  const classes = new Set(ownClasses(d, who).map((c) => str(c["id"])));
  const ids = new Set(d.classStaff.filter((x) => classes.has(str(x["class_id"])) && x["role"] === "teacher").map((x) => str(x["staff_id"])));
  return d.staff.filter((s) => ids.has(str(s["id"]))).map((s) => str(s["name"]));
}
