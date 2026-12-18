/**
 * E5 Quiz, the rule (plan 92 §5 E5, LA2, LA4, CR-FORMS-3; comp P3 E5, `designs/plan-92/build/p3.mjs:62–70`): a quiz's
 * settings on its host row (`assignments`: attempts, time limit, window, reveal), the students' extra time (their class
 * place's `extra_time`), "open now" for a live class, the lock, and the way to the questions in the Forms add-on.
 * Pure.
 *
 * The questions and the key are Forms' (P9 A1–A3, T12a): the app opens its builder at
 *   /add-ons/forms/forms/quizzes/<key>?from=<path>&context=<words>
 * or, for a lesson with no quiz yet, `/add-ons/forms/forms/quizzes/new?from=…&context=…&title=…`, which comes back to
 * `from` with `form=<key>` for the app to link (`assignments.form_id`).
 */
type Row = Record<string, unknown>;

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export type Reveal = "after_close" | "after_hand_in" | "never";
export const REVEALS: Reveal[] = ["after_close", "after_hand_in", "never"];

export interface QuizForm {
  attempts: string;
  minutes: string;
  /** The school's wall clock (`YYYY-MM-DDTHH:mm`), or empty. */
  opens: string;
  closes: string;
  reveal: Reveal;
}

export type QuizProblem = "attempts" | "minutes" | "opens" | "closes" | "window";

/** The host row's patch from the form, or why it can't be saved. `toInstant` reads a wall clock in the school's zone. */
export function quizPatch(form: QuizForm, toInstant: (wall: string) => string | null): Row | QuizProblem {
  const attempts = Number(form.attempts);
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 20) return "attempts";
  const minutes = form.minutes.trim() === "" ? null : Number(form.minutes);
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 600)) return "minutes";
  const opens = form.opens.trim() === "" ? null : toInstant(form.opens);
  if (form.opens.trim() !== "" && opens === null) return "opens";
  const closes = form.closes.trim() === "" ? null : toInstant(form.closes);
  if (form.closes.trim() !== "" && closes === null) return "closes";
  if (opens !== null && closes !== null && closes <= opens) return "window";
  return { attempts, minutes, opens_at: opens, due_at: closes, reveal: form.reveal };
}

/** Extra time a teacher may give: a share of the time limit (the quiz door takes the largest a student has). */
export const EXTRA_TIME = [10, 25, 50, 100] as const;

/** The students with extra time in a course's classes: their place, name, class and the share. */
export function extraTimeOf(members: Row[], classes: Row[], people: Row[]): { member: Row; name: string; className: string; percent: number }[] {
  const ids = new Set(classes.map((c) => str(c["id"])));
  return members
    .filter((m) => ids.has(str(m["class_id"])) && Number(m["extra_time"] ?? 0) > 0 && (m["left_on"] === null || m["left_on"] === undefined))
    .map((m) => ({
      member: m,
      name: str(people.find((p) => str(p["id"]) === str(m["person_id"]))?.["name"]),
      className: str(classes.find((c) => str(c["id"]) === str(m["class_id"]))?.["name"]),
      percent: Number(m["extra_time"]),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** How many students have started it (each person once). */
export const startedBy = (attempts: Row[]) => new Set(attempts.filter((a) => a["state"] !== "void").map((a) => str(a["person_id"]))).size;

/** The quiz is locked once a student starts it: the engine stamps `locked`; the attempts say so before it reads back. */
export const isLocked = (assignment: Row, attempts: Row[]) => assignment["locked"] === true || startedBy(attempts) > 0;

/** A path of the dashboard Forms goes back to (`from`): the app's quiz screen inside it, never another site. */
export const fromPath = (appKey: string, assignmentId: unknown) => `/a/${encodeURIComponent(appKey)}/quiz-settings/${encodeURIComponent(str(assignmentId))}`;

/** The Forms builder's address for this quiz, or for a new one when none is linked yet. */
export function formsAddress(assignment: Row, from: string, context: string): string {
  const q = new URLSearchParams({ from, context: context.slice(0, 200) });
  const key = str(assignment["form_id"]);
  if (key === "") {
    q.set("title", str(assignment["title"]).slice(0, 200));
    return `/add-ons/forms/forms/quizzes/new?${q.toString()}`;
  }
  return `/add-ons/forms/forms/quizzes/${encodeURIComponent(key)}?${q.toString()}`;
}

/** A forms row's key as Forms mints it (a uuid): what `form=` must be before the app links it. */
export const isFormKey = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
