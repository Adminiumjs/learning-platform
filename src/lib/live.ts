/**
 * E7 Live class, the rule (plan 92 §5 E7, D19, D24, LA2, LA20; comp P3 E7, `designs/plan-92/build/p3.mjs:88–99`): the
 * teacher's panel beside the call. The session's code and when it expires, who is here, the questions waiting, and
 * what may be opened now. Pure.
 *
 * The code (LA20): Adminium makes it and makes a new one each time `code_opened_at` changes (`rules.code.renew`); a
 * student's "I'm here" with it is taken for `CODE_MINUTES` from that moment (`gates.ts` `sessionCode`).
 */
type Row = Record<string, unknown>;

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const same = (a: unknown, b: unknown) => str(a) === str(b) && str(a) !== "";

/** How long a shown code takes students' "I'm here" (`manifest/gates.ts`, the attendance entry's `sessionCode.minutes`). */
export const CODE_MINUTES = 15;

export type Phase = "before" | "during" | "after";

/** Before, during or after the session, at a moment. */
export function phaseOf(session: Row, now: string): Phase {
  if (str(session["ends_at"]) !== "" && now >= str(session["ends_at"])) return "after";
  if (session["state"] === "done") return "after";
  return now >= str(session["starts_at"]) || session["state"] === "live" ? "during" : "before";
}

/** The code on show and until when, or null when none is open now. */
export function codeOf(session: Row, now: string): { code: string; expires: string } | null {
  const opened = str(session["code_opened_at"]);
  const code = str(session["code"]);
  if (opened === "" || code === "") return null;
  const expires = new Date(Date.parse(opened) + CODE_MINUTES * 60_000).toISOString();
  return now < expires && now >= opened ? { code, expires } : null;
}

export type Mark = "present" | "late" | "absent" | "excused" | "none";

export interface Here {
  member: Row;
  name: string;
  mark: Mark;
  row: Row | null;
  /** An absence note covering the session's day (D21: absent, family or other; never a reason). */
  note: Row | null;
}

/** The class's students for the session, by name, each with their mark (none yet) and any absence note for the day. */
export function attendanceOf(d: { members: Row[]; attendance: Row[]; people: Row[]; notes: Row[] }, session: Row, day: string): Here[] {
  return d.members
    .filter((m) => same(m["class_id"], session["class_id"]) && (m["left_on"] === null || m["left_on"] === undefined || str(m["left_on"]) > day))
    .map((m) => {
      const row = d.attendance.find((a) => same(a["session_id"], session["id"]) && same(a["person_id"], m["person_id"])) ?? null;
      const note = d.notes.find((n) => same(n["person_id"], m["person_id"]) && str(n["from_on"]) <= day && str(n["to_on"] ?? n["from_on"]) >= day) ?? null;
      return { member: m, name: str(d.people.find((p) => same(p["id"], m["person_id"]))?.["name"]), mark: (str(row?.["mark"]) || "none") as Mark, row, note };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** "13 of 14 · 1 late · 1 absent with a note". */
export function countsOf(list: Here[]): { here: number; of: number; late: number; absentNoted: number; absent: number } {
  return {
    here: list.filter((h) => h.mark === "present" || h.mark === "late").length,
    of: list.length,
    late: list.filter((h) => h.mark === "late").length,
    absentNoted: list.filter((h) => (h.mark === "absent" || h.mark === "excused") && h.note !== null).length,
    absent: list.filter((h) => h.mark === "absent" || h.mark === "excused").length,
  };
}

/** The attendance write for a mark: a new row, or the existing one moved; staff-marked. */
export function markWrite(session: Row, h: Here, mark: Exclude<Mark, "none">): { create: Row } | { update: { id: unknown; patch: Row } } | null {
  if (h.row !== null) return str(h.row["mark"]) === mark ? null : { update: { id: h.row["id"], patch: { mark, by: "staff" } } };
  return { create: { session_id: session["id"], class_id: session["class_id"], person_id: h.member["person_id"], session_at: session["starts_at"], mark, by: "staff" } };
}

/** Questions asked in the course and not yet answered, newest first (the panel shows the latest). */
export function questionsOf(posts: Row[], people: Row[], courseId: unknown, since: string): { post: Row; name: string }[] {
  return posts
    .filter((p) => same(p["course_id"], courseId) && (p["parent_id"] === null || p["parent_id"] === undefined) && (p["room_id"] === null || p["room_id"] === undefined) && p["hidden"] !== true && (p["answered_at"] === null || p["answered_at"] === undefined) && (p["person_id"] !== null && p["person_id"] !== undefined) && str(p["created_at"]) >= since)
    .sort((a, b) => str(b["created_at"]).localeCompare(str(a["created_at"])))
    .map((post) => ({ post, name: str(people.find((x) => same(x["id"], post["person_id"]))?.["name"]) }));
}

/** The course's quizzes a teacher may open now: not open yet (LA2's "open now" opens one before its date). */
export function quizzesToOpen(assignments: Row[], courseId: unknown, now: string): Row[] {
  return assignments.filter((a) => same(a["course_id"], courseId) && a["kind"] === "quiz" && !(str(a["opened_live_at"]) !== "" && str(a["opened_live_at"]) <= now) && !(str(a["opens_at"]) !== "" && str(a["opens_at"]) <= now));
}

/** The course's lessons with a file to share: their media holds a file (LA2 opens the lesson to the class now). */
export function filesToShare(lessons: Row[], media: Row[], courseId: unknown): Row[] {
  return lessons.filter((l) => same(l["course_id"], courseId) && media.some((m) => same(m["lesson_id"], l["id"]) && m["kind"] === "file"));
}
