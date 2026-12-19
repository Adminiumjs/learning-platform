/**
 * What T15b's teacher screens share (E6, E8, E9, E10, E11, E12, E13, E16): reading rows loosely, a person's own
 * classes and courses (Adminium already limits a teacher's rows to their own, `belongs.ts`; the sample port doesn't, so
 * each screen narrows to them too), names, and the school's clock.
 */
import { instantOfWall } from "../../staff/format.ts";
import type { Row, StaffMe, StaffPort } from "../../staff/port.ts";

export const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
export const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
export const same = (a: unknown, b: unknown) => str(a) === str(b);
export const byName = (a: Row, b: Row) => str(a["name"]).localeCompare(str(b["name"]));

/** Read a table the person may read; one they may not reads as nothing (a part of the screen they don't get). */
export async function rowsIf(port: StaffPort, ref: string): Promise<Row[]> {
  return port.me().can(ref, "read") ? port.rows(ref) : [];
}

/** The teaching roles see their own rows only; the office, the head and the owner see the school's. */
export const teaches = (me: StaffMe) => me.role === "teacher" || me.role === "assistant" || me.role === "instructor";

/** The staff rows that are this person (a person may hold more than one, e.g. after a hand-over). */
export const staffIdsOf = (staff: readonly Row[], me: StaffMe) => new Set(staff.filter((s) => same(s["user_id"], me.id)).map((s) => str(s["id"])));

export interface Reach {
  staff: Row[];
  courseStaff: Row[];
  classStaff: Row[];
  courses: Row[];
  classes: Row[];
}

/** The courses a person teaches: listed on `course_staff`, or the course's instructor; everyone else, all. */
export function myCourses(d: Reach, me: StaffMe): Row[] {
  if (!teaches(me)) return d.courses;
  const ids = staffIdsOf(d.staff, me);
  // An instructor reads no staff rows: their courses are open-teaching ones, and Adminium gives them only their own.
  if (d.staff.length === 0) return d.courses.filter((c) => c["owner"] === "instructor");
  return d.courses.filter((c) => ids.has(str(c["instructor_id"])) || d.courseStaff.some((x) => same(x["course_id"], c["id"]) && ids.has(str(x["staff_id"]))));
}

/** The classes a person teaches: listed on `class_staff`, or a class of a course they teach (Adminium's `classWays`). */
export function myClasses(d: Reach, me: StaffMe): Row[] {
  const live = (c: Row) => c["state"] !== "ended";
  if (!teaches(me)) return d.classes.filter(live);
  const ids = staffIdsOf(d.staff, me);
  const courses = new Set(myCourses(d, me).map((c) => str(c["id"])));
  return d.classes.filter((c) => live(c) && (courses.has(str(c["course_id"])) || d.classStaff.some((x) => same(x["class_id"], c["id"]) && ids.has(str(x["staff_id"])))));
}

/** A class's name as the comps write it in the picker: "B1 Evenings — Term 1", "Teen B1 — 2026/27". */
export function classLabel(c: Row, courses: readonly Row[]): string {
  const course = courses.find((x) => same(x["id"], c["course_id"]));
  const title = str(course?.["title"]);
  const name = str(c["name"]);
  return title.startsWith(name) ? title : title === "" ? name : `${name} · ${title}`;
}

/** The people on a class now, by name. */
export function classStudents(classId: unknown, members: readonly Row[], people: readonly Row[], today: string): Row[] {
  const on = members.filter((m) => same(m["class_id"], classId) && (m["left_on"] === null || m["left_on"] === undefined || str(m["left_on"]) > today));
  const ids = new Set(on.map((m) => str(m["person_id"])));
  return people.filter((p) => ids.has(str(p["id"]))).sort(byName);
}

/**
 * A name: the person's own, or for the instructor (who reads no people, D50) the short name the row about them keeps
 * (`student_name`, a post's `author_name`: LA39), or "A student".
 */
export function nameOf(people: readonly Row[], id: unknown, unnamed: string, row?: Row): string {
  return str(people.find((p) => same(p["id"], id))?.["name"]) || str(row?.["student_name"] ?? row?.["author_name"]) || unnamed;
}

export const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The school's day `n` days from `day` (YYYY-MM-DD). */
export function dayPlus(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The sample's clock: the comps' moment, Tue 13 Oct 2026, 09:20 in the school's zone. */
export const SAMPLE_TIME = "09:20";

/** Now, on the school's clock: the comps' moment on the sample (whose day is fixed), the real time on a live install. */
export function nowOf(port: StaffPort): string {
  return port.source === "sample" ? (instantOfWall(`${port.today()}T${SAMPLE_TIME}`, port.zone()) ?? new Date().toISOString()) : new Date().toISOString();
}
