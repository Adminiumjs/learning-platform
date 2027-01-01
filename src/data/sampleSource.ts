/**
 * The Tessera sample as a read-only source (the sample build only).
 *
 * The same rows Adminium holds once the sample is added (`resolveSample`, from
 * `seeds/learning-platform.sample.json` and the manifest), at the comps' moment:
 * Tue 13 Oct 2026, 09:20 Lisbon. T17 turns this into the demo world (writes, the
 * card, the clock); here it only reads, and its sign-in stands in for the
 * e-mail: any sample address, then the code `482917` (S6's board).
 */
import { finishOf, lacksLength } from "../lib/finish.ts";
import manifest from "../../manifest.json" with { type: "json" };
import { buildSample, SAMPLE_MOMENT } from "./sample.ts";
import { resolveSample, type ManifestTables, type ResolvedRow } from "./sample-sql.ts";
import { catalogueOf, type CatalogueRows, type CourseExtras } from "./catalogue.ts";
import * as D from "./school-data.js";
import * as T from "./school-sample-text.js";
import type { LegalShelf } from "./port.ts";
import type { GradeScale } from "./catalogue.ts";
import type { GuardianInvite, WardCard, WardView, WardWeek } from "./port.ts";
import type { CertificateCheck, CourseGrades, DeviceView, GuardianLinkView, MyInvoice, PurchaseView, ReferralsView, ReportCardView, TeamView, WithdrawalView } from "./port.ts";
import { purchaseOf, referralLink, withdrawalOf } from "./publicSource.ts";
import type { AttemptStart, AttemptSummary, PeerView, QuizAnswer, QuizQuestion, QuizView, WorkItem, WorkView } from "./port.ts";
import { StillPays } from "./stillPaying.ts";
import type { Agenda, AgendaItem, Application, ClassChange, CodeResult, Conversation, EnrolDone, Holding, LearnerPort, LessonNote, LessonStep, LessonView, LiveSession, Me, ModuleId, MyMembership, OutlineModule, Places, Post, Room } from "./port.ts";
import { schoolOf } from "./schoolRow.ts";
import { WaitingDoor, WithdrawRefused, SignInError } from "./port.ts";
import { billingOf, billingRow } from "../lib/billing.ts";
import { strippedName } from "../lib/peer.ts";
import { videoLink } from "../lib/lesson.ts";
import { lastWeek, nextWeekOf, weekOf as weekCounts } from "../lib/week.ts";

/** A submission's files, by name, whatever shape the row holds them in. */
const filesOf = (v: unknown): string[] => (Array.isArray(v) ? (v as unknown[]).map((f) => (typeof f === "string" ? f : typeof (f as { name?: unknown })?.name === "string" ? (f as { name: string }).name : "")).filter((n) => n !== "") : []);

/** The code the sample accepts, as S6's board shows it. */
export const SAMPLE_CODE = "482917";
/** The link token the sample opens (`/c#sample`). */
export const SAMPLE_LINK = "sample";

export type SampleRows = Record<string, ResolvedRow[]>;

let cached: SampleRows | null = null;
export function sampleRows(): SampleRows {
  cached ??= resolveSample(buildSample(), manifest as unknown as ManifestTables);
  return cached;
}

const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

export interface SampleSourceOptions {
  rows?: SampleRows;
  /** Who is signed in at the start (a sample address); nobody by default. */
  as?: string | null;
  /** Modules on; all three by default (Tessera runs all three kinds). */
  modules?: readonly ModuleId[];
  /** The world's clock (the demo moves it, T17); the sample's morning by default. */
  clock?: () => number;
  /**
   * Scores a handed-in quiz the way the server does (the demo, T17, with its own key): the read-only sample holds no
   * key, so without one an attempt waits to be scored, as LA4's would before its key is written.
   */
  scorer?: (quizTitle: string, answers: Readonly<Record<number, QuizAnswer>>) => { score: number; scoreOf: number; waiting: boolean } | null;
}

const num = (v: unknown): number | null => (typeof v === "number" ? v : null);

/** The catalogue's tables as the public entries would answer them: the same filters (`public.ts`). */
export function sampleCatalogueRows(rows: SampleRows): CatalogueRows {
  const t = (ref: string) => rows[ref] ?? [];
  return {
    courses: t("courses").filter((c) => c["state"] === "published"),
    offers: t("offers").filter((o) => o["state"] === "on_sale"),
    offer_courses: t("offer_courses"),
    membership_plans: t("membership_plans").filter((p) => p["active"] === true),
    plan_courses: t("plan_courses"),
    programmes: t("programmes").filter((p) => p["state"] === "open" || p["state"] === "running"),
    programme_courses: t("programme_courses"),
    terms: t("terms"),
    year_levels: t("year_levels"),
    term_breaks: t("term_breaks"),
  };
}

/** What only the sample can say on a card today (LA24): who teaches, and how many lessons. */
export function sampleExtras(rows: SampleRows): CourseExtras {
  const staff = new Map((rows["staff"] ?? []).map((s) => [s["id"], str(s["name"])]));
  const out: CourseExtras = new Map();
  for (const c of rows["courses"] ?? []) {
    const teachers = (rows["course_staff"] ?? [])
      .filter((cs) => cs["course_id"] === c["id"] && cs["role"] !== "assistant")
      .flatMap((cs) => staff.get(cs["staff_id"]) ?? []);
    const lessons = (rows["lessons"] ?? []).filter((l) => l["course_id"] === c["id"]).length;
    out.set(String(c["id"]), { teachers, ...(lessons > 0 ? { lessons } : {}) });
  }
  return out;
}

/**
 * The sample's members. A sample bundle can't write Adminium's own membership
 * rows yet (LA28), so the sample source holds them here: Aylin on Pick 3, as
 * the comps draw her (S2b, S5 "Use 1 of your 2 credits").
 */
export const SAMPLE_MEMBERS: Record<string, string> = { "aylin.demir@example.com": "Pick 3" };

/**
 * What a session's panel holds beyond the rows (S16): its agenda, the quiz the
 * teacher opens live and the materials. Session plans are not a table yet
 * (they are the teacher's, T15), so the sample holds the comps' session 9 here.
 */
export const SAMPLE_LIVE: Record<string, Pick<LiveSession, "agenda" | "quiz" | "materials">> = {
  "9": {
    agenda: [
      { title: "Warm-up: weekend plans", now: false },
      { title: "Interrupting politely", now: true },
      { title: "Role play: a project meeting", now: false },
      { title: "Quiz: meeting phrases", now: false },
    ],
    // The comps hold no questions for it, so it has no assignment row: S13 is not opened from here in the sample.
    quiz: { title: "Meeting phrases", questions: 5, minutes: 4, by: "Daniel", assignmentId: null },
    materials: [{ name: "Unit 5 phrases.pdf", url: null }],
  },
};

/** The code the sample's teacher shows on screen in session 9 (S16). */
export const SAMPLE_SESSION_CODE = "7QK4";

/** The class a past report card is about, where its class row is gone (last year's Teen A2: P1 S14r). */
const REPORT_CLASS: Record<string, string> = { "2025/26 · Term 3 · Teen A2": "Teen A2" };

/** The devices S20 lists (P1 S20, Joana): device sessions are Adminium's (LA13), so the sample holds the comp's two. */
export const SAMPLE_DEVICES: DeviceView[] = [
  { id: "d1", kind: "laptop", name: "Mac · Safari", thisDevice: true, keptUntil: "2026-11-12T09:20:00.000Z", lastSeen: null },
  { id: "d2", kind: "smartphone", name: "Android · Chrome", thisDevice: false, keptUntil: null, lastSeen: "2026-10-11T19:05:00.000Z" },
];

/** Ella's link code where the row holds none (P5 S23 `…/r/ella-f`). */
const SAMPLE_REFERRAL_CODE = "ella-f";

/** How many questions a pooled quiz draws from (P1 S13s: "6 questions drawn for you from 10"). */
const QUIZ_POOLS: Record<string, number> = { "Vocabulary 3": 10 };

/** The last day of this month, `YYYY-MM-DD`: a sample membership's paid-through day. */
const monthEnd = (now: Date): string => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
const addDays = (iso: string, n: number): string => new Date(Date.parse(iso) + n * 86_400_000).toISOString();

export function sampleSource(opts: SampleSourceOptions = {}): LearnerPort & { readonly signedInAs: string | null } {
  const moment = opts.clock ?? (() => SAMPLE_MOMENT);
  // The visit writes to its own copies of the work tables (slice 5), so the week reads what the learner did.
  const given = opts.rows ?? sampleRows();
  const rows: Record<string, Record<string, unknown>[]> = { ...given };
  for (const t of ["submissions", "attempts", "peer_reviews", "extensions", "approvals", "absence_notes"]) rows[t] = (given[t] ?? []).map((r) => ({ ...r }));
  const people = rows["people"] ?? [];
  const byEmail = (email: string) => people.find((p) => String(p["email"]).toLowerCase() === email.trim().toLowerCase());
  const yearClasses = new Set((rows["classes"] ?? []).filter((c) => c["year_level_id"] !== null).map((c) => c["id"]));
  const inSchool = (personId: unknown) => (rows["class_members"] ?? []).some((m) => m["person_id"] === personId && yearClasses.has(m["class_id"]));
  let session: string | null = opts.as ?? null;
  let pending: string | null = null;
  let tries = 5;
  const ageConfirmed = new Set<string>();
  const minors = new Set<string>();
  const modules = new Set<ModuleId>(opts.modules ?? ["creator", "academy", "school"]);
  /** The signed-in person's row id, or undefined. */
  const mine = () => (session === null ? undefined : byEmail(session)?.["id"]);
  // This read-only sample keeps a visit's saves and applications in memory (T17's demo world writes them).
  const savedNow = new Set<string>();
  const unsaved = new Set<string>();
  const applied: Application[] = [];
  // What this visit added: courses opened, waiting lists joined, credits used.
  const opened: Holding[] = [];
  const waitingNow = new Set<string>();
  const presentAt = new Set<string>();
  let feedToken = "9f2c4b7a1d8e6f30e41";
  // Slice 4: the visit's notes, posts, messages, positions and ticks.
  const notesNow: (Record<string, unknown> & { deleted?: boolean })[] = (rows["notes"] ?? []).map((n) => ({ ...n }));
  const postsNow: Record<string, unknown>[] = (rows["posts"] ?? []).map((p) => ({ ...p }));
  const messagesNow: Record<string, unknown>[] = (rows["conversation_messages"] ?? []).map((m) => ({ ...m }));
  const conversationsNow: Record<string, unknown>[] = (rows["conversations"] ?? []).map((c) => ({ ...c }));
  const positionNow = new Map<string, number>();
  const doneNow = new Map<string, boolean>();
  let nextId = 10_000;
  const at = () => new Date(moment()).toISOString();
  const nameOf = (personId: unknown) => str(people.find((p) => p["id"] === personId)?.["name"]) ?? "";
  const staffNamed = (user: unknown) => str((rows["staff"] ?? []).find((x) => x["user_id"] === user)?.["name"]);
  const lessonRow = (id: string) => (rows["lessons"] ?? []).find((l) => String(l["id"]) === id);
  const holds = (courseId: unknown) => {
    const who = mine();
    return who !== undefined && (enrolmentsOf(who).some((e) => e["course_id"] === courseId && e["state"] !== "ended") || opened.some((h) => h.courseId === String(courseId)));
  };
  const progressOf = (lessonId: unknown) => (rows["progress"] ?? []).find((p) => p["person_id"] === mine() && p["lesson_id"] === lessonId);
  const isDone = (lessonId: unknown) => doneNow.get(String(lessonId)) ?? (progressOf(lessonId)?.["completed_at"] != null || progressOf(lessonId)?.["marked_done_at"] != null);
  /** Seconds with the lesson's film in this visit: seven tenths of its length finish it, as Adminium counts it. */
  const timeNow = new Map<string, number>();
  const watched = (lessonId: string, seconds: number): boolean => {
    timeNow.set(lessonId, seconds);
    const l = lessonRow(lessonId);
    const minutes = num(l?.["minutes"]) ?? 0;
    if (l !== undefined && finishOf(l) !== "check" && minutes > 0 && seconds >= minutes * 42) doneNow.set(lessonId, true);
    return isDone(l?.["id"]);
  };
  const answersNow = new Map<string, Record<number, QuizAnswer>>();
  // Account (slice 7): what this visit changed.
  let cancelled = false;
  let nextPlanId: string | null = null;
  const withdrawnNow: WithdrawalView[] = [];
  /** The withdrawals sent by the form in this visit, by the key of their press. */
  const noticesNow: string[] = [];
  const invitedNow: TeamView["invites"] = [];
  const removedNow = new Set<string>();
  const isMinor = (who: unknown) => (rows["people"] ?? []).find((p) => p["id"] === who)?.["minor"] === true;
  const assignmentRow = (id: string) => (rows["assignments"] ?? []).find((a) => String(a["id"]) === id);
  const summaryOf = (t: Record<string, unknown>): AttemptSummary => ({
    id: String(t["id"]),
    n: num(t["n"]) ?? 1,
    state: t["state"] as AttemptSummary["state"],
    score: num(t["score"]),
    scoreOf: num(t["score_of"]),
    essayWaiting: t["essay_waiting"] === true,
    handedInAt: str(t["handed_in_at"]),
    endsAt: str(t["ends_at"]),
    late: t["late"] === true,
  });
  const attemptsOf = (assignment: unknown, who: unknown) =>
    (rows["attempts"] ?? [])
      .filter((t) => t["assignment_id"] === assignment && t["person_id"] === who)
      .sort((x, y) => (num(x["n"]) ?? 0) - (num(y["n"]) ?? 0))
      .map(summaryOf);
  /** A quiz's questions as Forms would serve them (no keys); null where the sample holds none. */
  const questionsOf = (a: Record<string, unknown>): QuizQuestion[] | null => {
    const q = (D.QUIZZES as { title: string; questions?: QuizQuestion[] }[]).find((x) => x.title === a["title"]);
    return q?.questions === undefined ? null : q.questions.map((x) => ({ n: x.n, kind: x.kind, points: x.points, text: x.text, ...(x.options === undefined ? {} : { options: [...x.options] }) }));
  };
  const signedIn = () => {
    if (mine() === undefined) throw new SignInError("other");
    return mine()!;
  };
  const ownEmail = () => (session === null ? undefined : String(byEmail(session)?.["email"] ?? "").toLowerCase());
  const courseOf = (id: string) => (rows["courses"] ?? []).find((c) => String(c["id"]) === id);
  const scaleOf = (v: unknown): GradeScale => (v === "twenty" || v === "letters" ? v : "percent");
  /** "A. D." from "Aylin Demir" (D53's initials). */
  const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => `${w[0]!.toUpperCase()}.`).join(" ");
  const offerOf = (id: string) => (rows["offers"] ?? []).find((o) => String(o["id"]) === id);
  const enrolmentsOf = (who: unknown) => (rows["enrolments"] ?? []).filter((e) => e["person_id"] === who);

  // ── Guardians (slice 8): a guardian reads their students' rows read-only, through the student's own reads. ──
  const proved = new Map<string, string>();
  let invitePending: { token: string; email: string } | null = null;
  const myWards = () => {
    const who = mine();
    const ids = new Set((rows["guardian_links"] ?? []).filter((l) => l["guardian_id"] === who && l["state"] === "active").map((l) => l["student_id"]));
    return people.filter((p) => ids.has(p["id"]));
  };
  const wardRow = (studentId: string) => {
    const p = myWards().find((x) => String(x["id"]) === studentId);
    if (p === undefined) throw new SignInError("other");
    return p;
  };
  const yearClassOf = (personId: unknown) => {
    const m = (rows["class_members"] ?? []).find((x) => x["person_id"] === personId && yearClasses.has(x["class_id"]));
    return m === undefined ? undefined : (rows["classes"] ?? []).find((c) => c["id"] === m["class_id"]);
  };
  const cardOf = (p: Record<string, unknown>): WardCard => {
    const cls = yearClassOf(p["id"]);
    const title = str(courseOf(String(cls?.["course_id"]))?.["title"]);
    return { id: String(p["id"]), name: str(p["name"]) ?? "", className: str(cls?.["name"]), year: title?.split(" — ")[1] ?? null };
  };
  const childOf = (p: Record<string, unknown>) => sampleSource({ rows: given, as: String(p["email"]), modules: [...(modules ?? [])], clock: moment });
  const staffName = (id: unknown) => str((rows["staff"] ?? []).find((s) => s["id"] === id || s["user_id"] === id)?.["name"]);
  const dayOfIso = (iso: string) => iso.slice(0, 10);
  const sessionsOfClass = (cls: Record<string, unknown> | undefined) =>
    cls === undefined ? [] : (rows["sessions"] ?? []).filter((s) => s["class_id"] === cls["id"]).sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"])));
  const REASON: Record<string, string> = { absent: "Absent", family: "Family", other: "Other" };
  const attendanceOf = (p: Record<string, unknown>) => {
    const sessions = rows["sessions"] ?? [];
    const notes = (rows["absence_notes"] ?? []).filter((a) => a["person_id"] === p["id"]);
    return (rows["attendance"] ?? [])
      .filter((a) => a["person_id"] === p["id"])
      .map((a) => {
        const on = dayOfIso(String(sessions.find((s) => s["id"] === a["session_id"])?.["starts_at"] ?? ""));
        const note = notes.find((n) => String(n["from_on"]) <= on && on <= String(n["to_on"]));
        const mark = a["mark"] === "absent" || a["mark"] === "excused" || a["mark"] === "late" ? (a["mark"] as "absent" | "excused" | "late") : ("present" as const);
        return { on, mark, note: note === undefined ? null : (REASON[String(note["reason"])] ?? null), mine: note !== undefined && note["guardian_id"] === mine() };
      })
      .sort((a, b) => b.on.localeCompare(a.on));
  };
  const inviteOf = (token: string): GuardianInvite | null => {
    const l = (rows["guardian_links"] ?? []).find((x) => `link-${String(x["id"])}` === token);
    if (l === undefined) return null;
    const student = people.find((p) => p["id"] === l["student_id"]);
    const on = proved.get(token);
    return {
      student: str(student?.["name"]) ?? "",
      school: schoolOf(rows["settings"]?.[0] ?? {}).name,
      ended: l["state"] === "ended",
      proved: on === undefined ? null : { on, waitingFor: student?.["minor"] === true ? "office" : "student" },
    };
  };

  const port: LearnerPort & { readonly signedInAs: string | null } = {
    source: "sample",
    now: () => moment(),
    get signedInAs() {
      return session;
    },
    school: async () => schoolOf(rows["settings"]?.[0] ?? {}),
    modules: async () => modules,
    me: async (): Promise<Me | null> => {
      if (session === null) return null;
      const row = byEmail(session);
      if (row === undefined) return null;
      const email = String(row["email"]);
      return {
        id: String(row["id"]),
        name: str(row["name"]),
        email,
        language: str(row["language"]),
        ageConfirmed: row["age_confirmed"] === true || ageConfirmed.has(email),
        minor: row["minor"] === true || minors.has(email),
        certificateName: row["certificate_name"] === "full" ? "full" : "initials",
        inSchool: inSchool(row["id"]),
        guards: (rows["guardian_links"] ?? []).some((l) => l["guardian_id"] === row["id"] && l["state"] === "active"),
      };
    },
    requestLink: async (email) => {
      pending = email.trim().toLowerCase();
      tries = 5;
    },
    verifyCode: async (email, code): Promise<CodeResult> => {
      if (pending !== email.trim().toLowerCase()) throw new SignInError("expired");
      if (tries <= 0) throw new SignInError("locked");
      if (code.replace(/\s/g, "") === SAMPLE_CODE && byEmail(email) !== undefined) {
        session = pending;
        pending = null;
        return { ok: true };
      }
      tries -= 1;
      return { ok: false, triesLeft: tries };
    },
    openLink: async (token) => {
      if (token !== SAMPLE_LINK || pending === null || byEmail(pending) === undefined) return false;
      session = pending;
      pending = null;
      return true;
    },
    confirmAge: async (answer) => {
      if (session === null) return;
      ageConfirmed.add(session);
      if (answer === "minor") minors.add(session);
    },
    tooYoung: async () => {
      const own = session !== null && Number(byEmail(session)?.id) >= 90_000;
      if (own) people.splice(people.findIndex((p) => p.email === session), 1);
      session = null;
      return own ? "erased" : "told";
    },
    // A stranger is taken in as a new person; somebody known is left as they are, and the answer is the same.
    makeAccount: async ({ name, email, language }) => {
      const at = email.trim().toLowerCase();
      if (byEmail(at) === undefined) people.push({ id: 90_000 + people.length, name: name.trim(), email: at, language, state: "active", minor: false, age_confirmed: false });
    },
    takeSeat: async (id) => (rows["seat_holders"] ?? []).some((h) => String(h["id"]) === id && String(h["email"] ?? "").toLowerCase() === session && (h["removed_at"] ?? null) === null),
    signOut: async () => {
      session = null;
    },
    signOutEverywhere: async () => {
      session = null;
    },
    keepSignedIn: async () => undefined,

    catalogue: async () => catalogueOf(sampleCatalogueRows(rows), sampleExtras(rows)),
    outline: async (courseId): Promise<OutlineModule[]> => {
      const lessons = (rows["lessons"] ?? []).filter((l) => String(l["course_id"]) === courseId);
      return (rows["modules"] ?? [])
        .filter((m) => String(m["course_id"]) === courseId)
        .sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0))
        .map((m) => ({
          id: String(m["id"]),
          title: str(m["title"]) ?? "",
          lessons: lessons
            .filter((l) => l["module_id"] === m["id"])
            .sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0))
            .map((l) => ({ id: String(l["id"]), title: str(l["title"]) ?? "", preview: l["preview"] === true, opensAt: str(l["opens_at"]) })),
        }));
    },
    holdings: async (): Promise<Holding[]> => {
      const who = mine();
      if (who === undefined) return [];
      return [
        ...enrolmentsOf(who).map((e) => ({
          courseId: String(e["course_id"]),
          way: e["way"] as Holding["way"],
          state: e["state"] as Holding["state"],
          lessonsDone: num(e["lessons_done"]),
          // 0 is "not counted", as the live source reads it.
          lessonsOf: num(e["lessons_of"]) || null,
          finishedAt: str(e["completed_at"]),
        })),
        ...opened,
      ];
    },
    saved: async () => {
      const who = mine();
      if (who === undefined) return [];
      const kept = (rows["saved_courses"] ?? [])
        .filter((r) => r["person_id"] === who)
        .sort((a, b) => String(b["created_at"]).localeCompare(String(a["created_at"])))
        .map((r) => String(r["course_id"]));
      const out = [...savedNow].filter((c) => !kept.includes(c)).reverse();
      for (const c of kept) if (!unsaved.has(c)) out.push(c);
      return out;
    },
    setSaved: async (courseId, on) => {
      if (mine() === undefined) throw new SignInError("other");
      if (on) {
        unsaved.delete(courseId);
        savedNow.add(courseId);
      } else {
        savedNow.delete(courseId);
        unsaved.add(courseId);
      }
    },
    applications: async (): Promise<Application[]> => {
      const who = mine();
      if (who === undefined) return [];
      return [
        ...(rows["applications"] ?? [])
          .filter((a) => a["person_id"] === who)
          .map((a) => ({ programmeId: String(a["programme_id"]), termId: a["term_id"] === null ? null : String(a["term_id"]), state: String(a["state"]) })),
        ...applied,
      ];
    },
    apply: async (programmeId, termId) => {
      if (mine() === undefined) throw new SignInError("other");
      applied.push({ programmeId, termId, state: "sent" });
    },

    joinOnline: async () => true,
    paysOnline: async () => true,
    memberships: async (): Promise<MyMembership[]> => {
      const who = mine();
      const planName = SAMPLE_MEMBERS[ownEmail() ?? ""];
      const plan = (rows["membership_plans"] ?? []).find((p) => p["name"] === planName);
      if (who === undefined || plan === undefined) return [];
      const used = [...enrolmentsOf(who), ...opened.map((h) => ({ way: h.way, state: h.state }))].filter((e) => e["way"] === "credit" && e["state"] !== "ended").length;
      const until = monthEnd(new Date(moment()));
      const renews = addDays(until, 1);
      return [
        {
          id: "m1",
          planId: String(plan["id"]),
          current: true,
          ending: cancelled,
          over: false,
          paidThrough: until,
          endsAt: cancelled ? until : null,
          creditsLeft: Math.max(0, (num(plan["credits"]) ?? 0) - used),
          renewsAt: cancelled ? null : renews,
          cancelTakesAt: cancelled ? null : until,
          nextPlanId,
          // The sample's members joined long before its day: their 14 days are over.
          withdrawUntil: null,
          renewalOnly: false,
          can: { cancel: !cancelled, undo: cancelled, change: !cancelled, manage: true },
        },
      ];
    },
    cancelMembership: async () => {
      cancelled = true;
      return null;
    },
    undoCancel: async () => {
      cancelled = false;
      return null;
    },
    withdrawMembership: async () => {
      throw new WithdrawRefused("not-now");
    },
    changePlan: async (_id, planId) => {
      nextPlanId = planId;
      return null;
    },
    // The sample has no payment service: the screen says so.
    manageCard: async () => null,

    saveDetails: async (name, language) => {
      const row = byEmail(session ?? "");
      if (row === undefined) throw new SignInError("other");
      row["name"] = name.trim();
      if (language !== null) row["language"] = language;
    },
    guardianLinks: async (): Promise<GuardianLinkView[]> => {
      const who = signedIn();
      return (rows["guardian_links"] ?? [])
        .filter((l) => l["student_id"] === who)
        .sort((a, b) => String(b["created_at"]).localeCompare(String(a["created_at"])))
        .map((l) => {
          const state = String(l["state"]);
          const byOffice = l["office_confirmed_at"] != null;
          return {
            id: String(l["id"]),
            name: str((rows["people"] ?? []).find((p) => p["id"] === l["guardian_id"])?.["name"]) ?? "",
            state: state === "active" ? "active" : state === "ended" ? "ended" : l["guardian_proved_at"] != null && l["started_by"] === "guardian" && !byOffice && l["student_accepted_at"] == null && !isMinor(who) ? "asked" : "waiting",
            since: str(l["office_confirmed_at"]) ?? str(l["student_accepted_at"]),
            endedOn: str(l["ended_at"]),
            endedByMe: l["ended_by"] === "student",
            byOffice,
            copies: isMinor(who),
          } satisfies GuardianLinkView;
        });
    },
    answerGuardian: async (linkId, accept) => {
      const l = (rows["guardian_links"] ?? []).find((x) => String(x["id"]) === linkId && x["student_id"] === signedIn());
      if (l === undefined) throw new Error("no such link");
      l["state"] = accept ? "active" : "ended";
      if (accept) l["student_accepted_at"] = new Date(moment()).toISOString();
      else Object.assign(l, { ended_at: new Date(moment()).toISOString(), ended_by: "student" });
    },
    endGuardian: async (linkId) => {
      const l = (rows["guardian_links"] ?? []).find((x) => String(x["id"]) === linkId && x["student_id"] === signedIn());
      if (l === undefined || l["office_confirmed_at"] != null) throw new Error("the office confirmed this link");
      Object.assign(l, { state: "ended", ended_at: new Date(moment()).toISOString(), ended_by: "student" });
    },
    devices: async () => {
      signedIn();
      return SAMPLE_DEVICES;
    },
    myData: async () => {
      const who = signedIn();
      const own: Record<string, unknown[]> = {};
      for (const [ref, list] of Object.entries(rows)) {
        const mineRows = list.filter((r) => r["person_id"] === who || r["buyer_id"] === who || r["student_id"] === who || (ref === "people" && r["id"] === who));
        if (mineRows.length > 0) own[ref] = mineRows;
      }
      return { blob: new Blob([JSON.stringify(own, null, 2)], { type: "application/json" }), filename: "my-data.json" };
    },
    stillPaying: async () => (mine() !== undefined && SAMPLE_MEMBERS[ownEmail() ?? ""] !== undefined && !cancelled ? { reason: "running", until: null } : null),
    forgetMe: async () => {
      signedIn();
      const paying = await port.stillPaying();
      if (paying !== null) throw new StillPays(paying);
      session = null;
    },
    purchases: async (): Promise<PurchaseView[]> => {
      const who = signedIn();
      const certs = (rows["certificates"] ?? []).filter((c) => c["person_id"] === who);
      const taken = new Set([...(rows["withdrawals"] ?? []).map((w) => String(w["purchase_id"])), ...withdrawnNow.map((w) => w.purchaseId)]);
      return (rows["purchases"] ?? [])
        .filter((p) => p["buyer_id"] === who)
        .sort((a, b) => String(a["created_at"]).localeCompare(String(b["created_at"])))
        .map((p) => {
          const offer = offerOf(String(p["offer_id"]));
          const view = purchaseOf(p, offer, certs, taken, moment(), rows["payments"] ?? []);
          const course = view.courseId === null ? undefined : courseOf(view.courseId);
          const key = (rows["people"] ?? []).find((x) => x["id"] === who)?.["name"];
          const plans = D.ENROLMENTS as readonly { person: string; course: string; parts?: { next?: string } }[];
          const courses = D.COURSES as readonly { id: string; title: string }[];
          const plan = plans.find((e) => (D.person(e.person) as { name?: string } | undefined)?.name === key && courses.find((c) => c.id === e.course)?.title === course?.["title"]);
          // A live course runs to its term's end (Term 1 for this autumn's purchases).
          const term = (D.TERMS as readonly { from: string; to: string }[]).find((t) => t.to >= view.boughtAt.slice(0, 10));
          return { ...view, nextPartOn: plan?.parts?.next ?? null, until: view.kind !== "recorded" ? (term?.to ?? null) : null };
        });
    },
    withdrawals: async (): Promise<WithdrawalView[]> => {
      const who = signedIn();
      const titleOf = (purchaseId: unknown) => str(offerOf(String((rows["purchases"] ?? []).find((p) => p["id"] === purchaseId)?.["offer_id"]))?.["title"]) ?? "";
      return [...withdrawnNow, ...(rows["withdrawals"] ?? []).filter((w) => w["person_id"] === who).map((w) => withdrawalOf(w, titleOf(w["purchase_id"])))];
    },
    withdraw: async (purchaseId) => {
      const who = signedIn();
      const p = (rows["purchases"] ?? []).find((x) => String(x["id"]) === purchaseId && x["buyer_id"] === who);
      if (p === undefined) throw new Error("no such purchase");
      const at = new Date(moment()).toISOString();
      // What is given back and kept, as the purchase works them out (a service started at once keeps the sessions had).
      const view = purchaseOf(p, offerOf(String(p["offer_id"])), [], new Set(), moment());
      const w = withdrawalOf(
        { id: `w${String((nextId += 1))}`, purchase_id: p["id"], received_at: at, refund_by: new Date(moment() + 14 * 86_400_000).toISOString(), kind: p["start_now"] ?? null, sessions_had: view.sessionsHad, sessions_of: view.sessionsOf, kept: view.kept, refund: view.refund, state: "received" },
        str(offerOf(String(p["offer_id"]))?.["title"]) ?? "",
      );
      withdrawnNow.unshift(w);
      return w;
    },
    // The sample sends nothing: it answers as a school would, a number and the moment, and takes the same press once.
    withdrawNotice: async (notice, _language, key) => {
      const at = noticesNow.indexOf(key);
      if (at < 0) noticesNow.push(key);
      return { ...notice, number: `WD-${String(1001 + (at < 0 ? noticesNow.length - 1 : at))}`, receivedAt: new Date(moment()).toISOString() };
    },
    cancelByForm: async (form) => ({ ...form, receivedAt: new Date(moment()).toISOString(), sentTo: form.email.replace(/^(.).*(@.*)$/, "$1…$2") }),
    invoices: async (): Promise<MyInvoice[]> => {
      // A guardian pays their students' invoices (G1 Invoices), so theirs are their students'.
      const names = new Set([str(people.find((x) => x["id"] === signedIn())?.["name"]), ...myWards().map((p) => str(p["name"]))]);
      const all = D.INVOICES as readonly { no: string; what: string; amount: number; state: string; student?: string; due?: string; paid?: string | null }[];
      return all.filter((i) => names.has(i.student ?? null)).map((i) => ({ no: i.no, what: i.what, amount: i.amount / 100, state: i.state === "paid" ? "paid" : "due", due: i.due ?? null, paid: i.paid ?? null }));
    },
    billing: async () => {
      const row = byEmail(session ?? "");
      return row === undefined ? null : billingOf(row);
    },
    saveBilling: async (billing) => {
      const row = byEmail(session ?? "");
      if (row === undefined) throw new SignInError("other");
      Object.assign(row, billingRow(billing));
    },
    // The sample school draws no papers: its invoices have no key to open one by.
    invoicePaper: () => Promise.reject(new WaitingDoor(["the printed invoice"])),
    referrer: async (code) => {
      const aff = (rows["affiliates"] ?? []).find((a) => a["state"] === "active" && (str(a["code"]) ?? SAMPLE_REFERRAL_CODE) === code);
      const name = str((rows["people"] ?? []).find((x) => x["id"] === aff?.["person_id"])?.["name"]);
      return aff === undefined || name === null ? null : name.split(" ")[0]!;
    },
    // The sample keeps no clicks: Allow only closes the line.
    allowReferral: async () => undefined,
    legal: async (): Promise<LegalShelf> => {
      const md = (sections: readonly (readonly [string, string])[]) => sections.map(([h, p]) => `## ${h}\n\n${p}`).join("\n\n");
      const S = D.SCHOOL as { name: string; address: string; email: string; phone: string };
      const notice: [string, string][] = [
        ["Who runs this site", `${S.name}, ${S.address}. (SAMPLE)`],
        ["Contact", `${S.email}, ${S.phone}. (SAMPLE)`],
      ];
      const en = (body: string) => ({ body, language: "en" });
      return {
        version: T.VERSION.n,
        publishedAt: "2026-10-01T00:00:00.000Z",
        texts: { notice: en(md(notice)), privacy: en(md(T.LEGAL.privacy.sections)), terms: en(md(T.LEGAL.terms.sections)), withdrawal: en(md(T.LEGAL.withdrawal.sections)), accessibility: en(md(T.LEGAL.accessibility.sections)) },
      };
    },
    accountRoles: async () => {
      const who = mine();
      return { team: (rows["seats"] ?? []).some((s) => s["buyer_id"] === who), affiliate: (rows["affiliates"] ?? []).some((a) => a["person_id"] === who && a["state"] === "active") };
    },
    team: async (): Promise<TeamView | null> => {
      const who = signedIn();
      const seat = (rows["seats"] ?? []).find((s) => s["buyer_id"] === who);
      if (seat === undefined) return null;
      const list = (rows["seat_holders"] ?? []).filter((h) => h["seat_id"] === seat["id"]);
      const all = list.filter((h) => h["removed_at"] == null && !removedNow.has(String(h["id"])));
      // The comps' seven holders (two not started yet), then the invite still open.
      const named = (h: Record<string, unknown>) => D.SEAT_HOLDERS[list.indexOf(h)] !== undefined;
      const accepted = all.filter(named);
      const statusOf = (i: number): TeamView["holders"][number]["status"] => {
        const s = (D.SEAT_HOLDERS as readonly { status: string }[])[i]?.status;
        return s === "Finished" ? "finished" : s === "Started" ? "started" : "not_started";
      };
      return {
        company: str(seat["company"]) ?? "",
        course: str(offerOf(String(seat["offer_id"]))?.["title"]) ?? "",
        seats: num(seat["count"]) ?? 0,
        // The holders' names as the comps give them (first name and initial): a seat shows no more (D49's privacy).
        holders: accepted.map((h) => ({ id: String(h["id"]), name: String(D.SEAT_HOLDERS[list.indexOf(h)]?.name), status: statusOf(list.indexOf(h)) })),
        invites: [...all.filter((h) => !named(h)).map((h) => ({ id: String(h["id"]), email: String(h["email"]), sent: String(h["invited_at"]) })), ...invitedNow],
      };
    },
    inviteSeat: async (email) => {
      signedIn();
      invitedNow.push({ id: `i${String((nextId += 1))}`, email: email.trim().toLowerCase(), sent: new Date(moment()).toISOString() });
    },
    removeSeat: async (holderId) => {
      signedIn();
      const i = invitedNow.findIndex((x) => x.id === holderId);
      if (i >= 0) invitedNow.splice(i, 1);
      else removedNow.add(holderId);
    },
    saveTax: async (d) => {
      const aff = (rows["affiliates"] ?? []).find((a) => a["person_id"] === signedIn());
      if (aff !== undefined) Object.assign(aff, { tax_name: d.name, tax_country: d.country, tax_id: d.id, tax_address: d.address, tax_business: d.business, tax_data_at: new Date(moment()).toISOString() });
    },
    referrals: async (): Promise<ReferralsView | null> => {
      const who = signedIn();
      const aff = (rows["affiliates"] ?? []).find((a) => a["person_id"] === who && a["state"] === "active");
      if (aff === undefined) return null;
      const key = str((rows["people"] ?? []).find((x) => x["id"] === who)?.["email"])?.split(".")[0];
      const ledger = (D.LEDGER as { lines: readonly { payee: string; kind: string; date: string; amount: number }[] }).lines.filter((l) => l.payee === key);
      return {
        link: referralLink(str(aff["code"]) ?? SAMPLE_REFERRAL_CODE),
        lines: (rows["referrals"] ?? [])
          .filter((r) => r["affiliate_id"] === aff["id"] && r["state"] !== "clicked")
          .sort((a, b) => String(b["created_at"]).localeCompare(String(a["created_at"])))
          .map((r) => {
            const own = r["state"] === "refused";
            const line = ledger.find((l) => l.kind === (own ? "refused" : "referral") && l.date === String(r["created_at"]).slice(0, 10));
            const sold = (rows["purchases"] ?? []).find((p) => p["referral_id"] === r["id"]);
            const title = sold === undefined ? null : str(offerOf(String(sold["offer_id"]))?.["title"]);
            return { id: String(r["id"]), on: String(r["created_at"]), own, title, amount: line === undefined ? null : line.amount / 100, payableFrom: str(r["payable_at"]), why: str(r["refused_why"]) };
          }),
        taxGiven: aff["tax_data_at"] != null,
      };
    },
    // The sample charges nothing: the screen says so.
    joinPlan: async () => null,
    places: async (courseId): Promise<Places | null> => {
      const cls = (rows["classes"] ?? []).find((c) => String(c["course_id"]) === courseId && c["state"] !== "ended");
      if (cls === undefined) return null;
      const waiting = (rows["waiting_list"] ?? []).filter((w) => w["class_id"] === cls["id"] && w["state"] === "waiting");
      const cap = num(courseOf(courseId)?.["places"]);
      const taken = (rows["enrolments"] ?? []).filter((e) => e["class_id"] === cls["id"] && e["state"] !== "ended").length;
      const own = waiting.some((w) => w["person_id"] === mine()) || waitingNow.has(courseId);
      return { classId: String(cls["id"]), full: waiting.length > 0 || (cap !== null && taken >= cap), waiting: waiting.length + (waitingNow.has(courseId) ? 1 : 0), mine: own };
    },
    joinWaitingList: async (courseId) => {
      if (mine() === undefined) throw new SignInError("other");
      waitingNow.add(courseId);
    },
    wards: async (): Promise<WardCard[]> => {
      signedIn();
      return myWards().map(cardOf);
    },
    ward: async (studentId: string): Promise<WardView> => {
      const p = wardRow(studentId);
      const child = childOf(p);
      const now = moment();
      const today = new Date(now).toISOString().slice(0, 10);
      const cls = yearClassOf(p["id"]);
      const sessions = sessionsOfClass(cls);
      const agenda = await child.agenda(new Date(now).toISOString(), addDays(new Date(now).toISOString(), 7));
      const nextS = sessions.find((s) => Date.parse(String(s["starts_at"])) > now);
      const nextChange = nextS === undefined ? undefined : agenda.changes.find((c) => c.on === dayOfIso(String(nextS["starts_at"])));
      const week = now + 7 * 86_400_000;
      const work = await child.workList();
      const grades = await child.grades();
      const draft = (rows["report_cards"] ?? []).find((r) => r["person_id"] === p["id"] && r["state"] === "draft");
      const teacher = cls === undefined ? undefined : (rows["class_staff"] ?? []).find((s) => s["class_id"] === cls["id"] && s["role"] === "teacher");
      const school = schoolOf(rows["settings"]?.[0] ?? {});
      return {
        student: cardOf(p),
        next: nextS === undefined ? null : { startsAt: String(nextS["starts_at"]), endsAt: String(nextS["ends_at"]), room: nextChange?.room ?? str(cls?.["room"]), changed: nextChange !== undefined },
        classToday: sessions.some((s) => dayOfIso(String(s["starts_at"])) === today),
        classDays: [...new Set(sessions.filter((s) => dayOfIso(String(s["starts_at"])) >= today).map((s) => dayOfIso(String(s["starts_at"]))))].slice(0, 6),
        changes: agenda.changes,
        notices: agenda.notices,
        due: work
          .filter((w) => Date.parse(w.dueAt) >= now && Date.parse(w.dueAt) <= week && !(w.kind === "work" && w.handedIn))
          .map((w) => ({ id: w.id, title: w.title, dueAt: w.dueAt, started: w.kind === "work" && w.draftSaved })),
        grades: grades.flatMap((g) => [...g.items].reverse().flatMap((i) => (i.mark === null ? [] : [{ id: i.id, title: i.title, mark: i.mark, outOf: i.outOf, scale: g.scale }]))),
        reportCards: await child.reportCards(),
        nextReportBy: str(draft?.["due_on"]),
        approvals: (rows["approvals"] ?? [])
          .filter((a) => a["student_id"] === p["id"] && a["asked_guardian_id"] === mine() && a["state"] === "waiting")
          .map((a) => {
            const offer = offerOf(String(a["offer_id"]));
            return { id: String(a["id"]), title: str(courseOf(String(a["course_id"]))?.["title"]) ?? str(offer?.["title"]) ?? "", price: num(offer?.["price"]) ?? Number(offer?.["price"] ?? 0), currency: school.currency, askedAt: String(a["created_at"]) };
          }),
        attendance: attendanceOf(p),
        absenceNotes: (rows["absence_notes"] ?? [])
          .filter((a) => a["person_id"] === p["id"] && a["guardian_id"] === mine())
          .map((a) => ({ id: String(a["id"]), from: String(a["from_on"]), to: String(a["to_on"]), reason: REASON[String(a["reason"])] ?? "", sentAt: String(a["created_at"]), seenBy: staffName(a["seen_by"]) })),
        invoices: await child.invoices(),
        conversations: (await child.conversations()).filter((c) => c.copiesGuardian),
        teacher: staffName(teacher?.["staff_id"]),
      };
    },
    wardWeek: async (studentId: string, weekOf: string): Promise<WardWeek> => {
      const p = wardRow(studentId);
      const child = childOf(p);
      // The rule is `lib/week.ts` (T18): the school week before `weekOf`'s, Monday to Friday.
      const range = lastWeek(weekOf);
      const { from, to } = range;
      const titleOf = new Map((await child.grades()).flatMap((g) => g.items.map((i) => [i.id, i] as const)));
      const counts = weekCounts(range, {
        sessions: sessionsOfClass(yearClassOf(p["id"])).map((s) => ({ startsAt: String(s["starts_at"]), cancelled: s["state"] === "cancelled" })),
        marks: attendanceOf(p),
        handIns: [...(rows["submissions"] ?? []), ...(rows["attempts"] ?? [])].filter((s) => s["person_id"] === p["id"]).map((s) => (s["handed_in_at"] ?? s["submitted_at"] ?? null) as string | null),
        open: (await child.workList()).map((w) => ({ title: w.title, dueAt: w.dueAt, handedIn: w.kind === "work" && w.handedIn })),
        grades: (rows["grades"] ?? [])
          .filter((g) => g["person_id"] === p["id"])
          .flatMap((g) => {
            const item = titleOf.get(String(g["grade_item_id"]));
            return item === undefined ? [] : [{ title: item.title, mark: item.mark, outOf: item.outOf, released: g["released"] === true, gradedAt: (g["graded_at"] ?? null) as string | null }];
          }),
      });
      const next = nextWeekOf(range);
      const agenda = await child.agenda(`${next.from}T00:00:00Z`, `${next.to}T23:59:59Z`);
      return { student: cardOf(p), from, to, ...counts, changes: agenda.changes };
    },
    answerApproval: async (approvalId: string, approve: boolean) => {
      const a = (rows["approvals"] ?? []).find((x) => String(x["id"]) === approvalId && x["asked_guardian_id"] === signedIn());
      if (a !== undefined) a["guardian_id"] = signedIn();
      if (a === undefined) throw new SignInError("other");
      a["state"] = approve ? "approved" : "declined";
      a["decided_at"] = new Date(moment()).toISOString();
      // The sample has no payment service: nothing is charged, the purchase waits for the office.
      return null;
    },
    sendAbsence: async (studentId: string, on: string, reason: "absent" | "family" | "other", note: string) => {
      const p = wardRow(studentId);
      const sentAt = new Date(moment()).toISOString();
      const list = rows["absence_notes"] ?? (rows["absence_notes"] = []);
      list.push({ id: list.length + 100, created_at: sentAt, person_id: p["id"], guardian_id: mine(), from_on: on, to_on: on, reason, note: note.trim() === "" ? null : note.trim(), seen_by: null, seen_at: null });
      const cls = yearClassOf(p["id"]);
      const teacher = cls === undefined ? undefined : (rows["class_staff"] ?? []).find((s) => s["class_id"] === cls["id"] && s["role"] === "teacher");
      return { sentAt, to: staffName(teacher?.["staff_id"]) };
    },
    invitation: async (token: string) => inviteOf(token),
    proveInviteEmail: async (token: string, email: string) => {
      const l = (rows["guardian_links"] ?? []).find((x) => `link-${String(x["id"])}` === token);
      const g = people.find((p) => p["id"] === l?.["guardian_id"]);
      // Only the invited address gets a code; any other gets the same answer and no mail.
      invitePending = String(g?.["email"] ?? "").toLowerCase() === email.trim().toLowerCase() ? { token, email: email.trim().toLowerCase() } : null;
      tries = 5;
    },
    checkInviteCode: async (token: string, code: string) => {
      if (invitePending?.token !== token || code.replace(/\s/g, "") !== SAMPLE_CODE) {
        tries -= 1;
        return { ok: false, triesLeft: Math.max(tries, 0) };
      }
      proved.set(token, new Date(moment()).toISOString());
      invitePending = null;
      return inviteOf(token)!;
    },
    guardian: async () => {
      const who = mine();
      const link = (rows["guardian_links"] ?? []).find((l) => l["student_id"] === who && l["state"] === "active");
      const name = link === undefined ? null : str(people.find((p) => p["id"] === link["guardian_id"])?.["name"]);
      return name === null ? null : { name };
    },
    certificates: async () => {
      const who = mine();
      if (who === undefined) return [];
      return (rows["certificates"] ?? [])
        .filter((c) => c["person_id"] === who)
        .map((c) => ({
          courseId: c["course_id"] === null ? null : String(c["course_id"]),
          title: str(c["title"]) ?? "",
          holder: str(c["holder_name"]) ?? "",
          issuedOn: String(c["issued_on"]),
          code: str(c["code"]),
          revoked: c["revoked_at"] !== null,
          expiresOn: str(c["expires_on"]),
          revokedAt: str(c["revoked_at"]),
          revokedReason: str(c["revoked_reason"]),
        }));
    },
    agenda: async (from, to): Promise<Agenda> => {
      const who = mine();
      if (who === undefined) return { items: [], changes: [], notices: [], copyTo: null };
      const inRange = (iso: unknown) => typeof iso === "string" && iso.slice(0, 10) >= from && iso.slice(0, 10) <= to;
      const memberOf = (rows["class_members"] ?? []).filter((m) => m["person_id"] === who && m["left_on"] === null);
      const classIds = new Set(memberOf.map((m) => m["class_id"]));
      const classes = new Map((rows["classes"] ?? []).map((c) => [c["id"], c]));
      const staffName = (id: unknown) => str((rows["staff"] ?? []).find((x) => x["id"] === id)?.["name"]) ?? "";
      const held = new Set(enrolmentsOf(who).filter((e) => e["state"] === "active").map((e) => e["course_id"]));
      const extra = num(memberOf.find((m) => m["extra_time"] !== null)?.["extra_time"]);
      const items: AgendaItem[] = [];
      for (const x of rows["sessions"] ?? []) {
        if (!classIds.has(x["class_id"]) || !inRange(x["starts_at"])) continue;
        const cls = classes.get(x["class_id"]);
        items.push({ kind: "session", id: String(x["id"]), courseId: String(x["course_id"]), className: str(cls?.["name"]) ?? "", n: num(x["n"]) ?? 0, startsAt: String(x["starts_at"]), endsAt: String(x["ends_at"]), recorded: x["recorded"] === true, online: str(x["meeting_link"]) !== null, room: str(cls?.["room"]) });
      }
      for (const a of rows["assignments"] ?? []) {
        if (!held.has(a["course_id"])) continue;
        const base = { id: String(a["id"]), courseId: String(a["course_id"]), title: str(a["title"]) ?? "" };
        if (a["kind"] === "peer") {
          if (!inRange(a["peer_ends_at"])) continue;
          const mineToDo = (rows["peer_assignments"] ?? []).filter((p) => p["assignment_id"] === a["id"] && p["reviewer_id"] === who);
          const done = mineToDo.filter((p) => (rows["peer_reviews"] ?? []).some((r) => r["peer_assignment_id"] === p["id"])).length;
          if (mineToDo.length > 0) items.push({ ...base, kind: "peer", dueAt: String(a["peer_ends_at"]), left: mineToDo.length - done, of: mineToDo.length });
          continue;
        }
        if (!inRange(a["due_at"])) continue;
        if (a["kind"] === "quiz") {
          const taken = (rows["attempts"] ?? []).filter((t) => t["assignment_id"] === a["id"] && t["person_id"] === who).length;
          const allowed = num(a["attempts"]) ?? 1;
          if (taken >= allowed) continue;
          const minutes = num(a["minutes"]);
          items.push({ ...base, kind: "quiz", dueAt: String(a["due_at"]), attemptsLeft: allowed - taken, nextAttempt: taken + 1, minutes: minutes === null ? null : Math.round(minutes * (1 + (extra ?? 0) / 100)), extraTime: extra !== null && extra > 0 });
        } else {
          const sub = (rows["submissions"] ?? []).find((t) => t["assignment_id"] === a["id"] && t["person_id"] === who);
          items.push({ ...base, kind: "work", dueAt: String(a["due_at"]), draftSaved: sub?.["state"] === "draft", handedIn: sub !== undefined && sub["state"] !== "draft" });
        }
      }
      items.sort((a, b) => ("startsAt" in a ? a.startsAt : a.dueAt).localeCompare("startsAt" in b ? b.startsAt : b.dueAt));
      const slots = new Map((rows["timetable_slots"] ?? []).map((t) => [t["id"], t]));
      const changes: ClassChange[] = (rows["timetable_changes"] ?? [])
        .filter((c) => classIds.has(c["class_id"]) && inRange(c["on_date"]))
        .map((c) => ({
          kind: (c["kind"] === "room" || c["kind"] === "substitute" || c["kind"] === "time" ? c["kind"] : "cancelled") as ClassChange["kind"],
          on: String(c["on_date"]),
          className: str(classes.get(c["class_id"])?.["name"]) ?? "",
          room: str(c["room"]),
          usualRoom: str(slots.get(c["slot_id"])?.["room"]) ?? str(classes.get(c["class_id"])?.["room"]),
          teacher: c["staff_id"] === null ? null : staffName(c["staff_id"]),
        }));
      const staffByUser = (user: unknown) => str((rows["staff"] ?? []).find((x) => x["user_id"] === user)?.["name"]) ?? "";
      const notices = (rows["announcements"] ?? [])
        .filter((a) => classIds.has(a["class_id"]) && typeof a["sent_at"] === "string" && String(a["sent_at"]).slice(0, 10) <= to)
        .map((a) => ({ from: staffByUser(a["sent_by"]), body: str(a["body"]) ?? "", at: String(a["sent_at"]) }));
      const me = people.find((p) => p["id"] === who);
      return { items, changes, notices, copyTo: me?.["minor"] === true ? ((await port.guardian())?.name ?? null) : null };
    },
    liveSession: async (sessionId): Promise<LiveSession> => {
      const x = (rows["sessions"] ?? []).find((s) => String(s["id"]) === sessionId);
      if (x === undefined) throw new SignInError("other");
      const cls = (rows["classes"] ?? []).find((c) => c["id"] === x["class_id"]);
      const recs = (rows["recordings"] ?? []).filter((r) => r["class_id"] === x["class_id"]);
      const own = recs.find((r) => r["session_id"] === x["id"]);
      const keep = recs.find((r) => r["remove_on"] !== null);
      const keepDays = keep === undefined ? null : Math.round((Date.parse(`${String(keep["remove_on"])}T12:00:00Z`) - Date.parse(String(keep["created_at"]))) / 86_400_000);
      const extra = SAMPLE_LIVE[sessionId] ?? { agenda: [], quiz: null, materials: [] };
      return {
        id: sessionId,
        n: num(x["n"]) ?? 0,
        className: str(cls?.["name"]) ?? "",
        startsAt: String(x["starts_at"]),
        endsAt: String(x["ends_at"]),
        recorded: x["recorded"] === true,
        keepDays,
        meetingLink: str(x["meeting_link"]),
        ...extra,
        recording: own === undefined ? null : { url: str(own["link"]), removeOn: str(own["remove_on"]) },
        present: presentAt.has(sessionId),
      };
    },
    sendSessionCode: async (sessionId, code) => {
      if (mine() === undefined) throw new SignInError("other");
      const ok = code.replace(/\s/g, "").toUpperCase() === SAMPLE_SESSION_CODE;
      if (ok) presentAt.add(sessionId);
      return ok;
    },
    askLive: async () => {
      if (mine() === undefined) throw new SignInError("other");
    },
    calendarFeed: async () => `https://tessera.example/feed/u/${feedToken}`,
    resetCalendarFeed: async () => {
      feedToken = `${feedToken.slice(4)}${feedToken.slice(0, 4)}`;
      return `https://tessera.example/feed/u/${feedToken}`;
    },
    lesson: async (lessonId): Promise<LessonView> => {
      signedIn();
      const l = lessonRow(lessonId);
      if (l === undefined || !holds(l["course_id"])) throw new SignInError("other");
      const nowIso = at();
      const courseLessons = (rows["lessons"] ?? []).filter((x) => x["course_id"] === l["course_id"]).sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0));
      const modules = (rows["modules"] ?? []).filter((m) => m["course_id"] === l["course_id"]).sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0));
      const mod = modules.find((m) => m["id"] === l["module_id"]);
      const needsOf = (lesson: Record<string, unknown>) => {
        const pre = (rows["lesson_prerequisites"] ?? []).find((p) => p["lesson_id"] === lesson["id"]);
        if (pre === undefined || isDone(pre["needs_lesson_id"])) return null;
        const need = lessonRow(String(pre["needs_lesson_id"]));
        return need === undefined ? null : { id: String(need["id"]), title: str(need["title"]) ?? "" };
      };
      const lockedAt = (lesson: Record<string, unknown>) => (typeof lesson["opens_at"] === "string" && lesson["opens_at"] > nowIso ? (lesson["opens_at"] as string) : null);
      const steps: LessonStep[] = courseLessons
        .filter((x) => x["module_id"] === l["module_id"])
        .map((x) => ({
          id: String(x["id"]),
          title: str(x["title"]) ?? "",
          state: x["id"] === l["id"] ? "now" : lockedAt(x) !== null ? "locked" : isDone(x["id"]) ? "done" : "open",
          opensAt: lockedAt(x),
        }));
      const nextMod = mod === undefined ? undefined : modules[modules.indexOf(mod) + 1];
      const nextFirst = nextMod === undefined ? undefined : courseLessons.find((x) => x["module_id"] === nextMod["id"]);
      const media = (rows["lesson_media"] ?? []).filter((m) => m["lesson_id"] === l["id"]).sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0));
      const video = media.find((m) => m["kind"] === "video" || m["kind"] === "video_link");
      const i = courseLessons.indexOf(l);
      return {
        id: lessonId,
        courseId: String(l["course_id"]),
        courseTitle: str(courseOf(String(l["course_id"]))?.["title"]) ?? "",
        title: str(l["title"]) ?? "",
        body: str(l["body"]),
        module: { title: str(mod?.["title"]) ?? "", position: num(mod?.["position"]) ?? 0 },
        steps,
        nextLocked: nextFirst !== undefined && lockedAt(nextFirst) !== null ? { module: str(nextMod?.["title"]) ?? "", opensAt: lockedAt(nextFirst)! } : null,
        video: video === undefined ? null : { seconds: num(video["seconds"]), url: video["kind"] === "video_link" ? null : (str(video["link"]) ?? str(video["file"])), captions: str(video["captions_language"]), film: null, embed: video["kind"] === "video_link" ? (videoLink(str(video["link"]) ?? "")?.embed ?? null) : null },
        files: media.filter((m) => m["kind"] === "file").map((m) => ({ name: (str(m["file"]) ?? str(m["link"]) ?? "").split("/").pop() ?? "", url: str(m["link"]) ?? str(m["file"]) })),
        transcript: str(media.find((m) => m["kind"] === "captions")?.["file"]) ?? null,
        position: positionNow.get(lessonId) ?? num(progressOf(l["id"])?.["position"]) ?? 0,
        done: isDone(l["id"]),
        finish: finishOf(l),
        ticked: finishOf(l) === "tick" && isDone(l["id"]),
        lacksLength: lacksLength(l),
        opensAt: lockedAt(l),
        needs: needsOf(l),
        previousId: i > 0 ? String(courseLessons[i - 1]!["id"]) : null,
        nextId: i >= 0 && i < courseLessons.length - 1 ? String(courseLessons[i + 1]!["id"]) : null,
      };
    },
    savePosition: async (lessonId, seconds) => {
      signedIn();
      positionNow.set(lessonId, Math.max(0, Math.round(seconds)));
      return watched(lessonId, Math.max(timeNow.get(lessonId) ?? num(progressOf(lessonRow(lessonId)?.["id"])?.["seconds"]) ?? 0, seconds));
    },
    addTime: async (lessonId, seconds) => {
      signedIn();
      return watched(lessonId, (timeNow.get(lessonId) ?? num(progressOf(lessonRow(lessonId)?.["id"])?.["seconds"]) ?? 0) + seconds);
    },
    markDone: async (lessonId, done) => {
      signedIn();
      // A tick finishes only a lesson with no film and no check.
      const l = lessonRow(lessonId);
      if (l !== undefined && finishOf(l) === "tick") doneNow.set(lessonId, done);
    },
    notes: async (lessonId): Promise<LessonNote[]> => {
      const who = signedIn();
      return notesNow
        .filter((n) => !n.deleted && n["person_id"] === who && String(n["lesson_id"]) === lessonId)
        .sort((a, b) => (num(a["at_second"]) ?? 0) - (num(b["at_second"]) ?? 0))
        .map((n) => ({ id: String(n["id"]), atSecond: num(n["at_second"]), body: str(n["body"]) ?? "" }));
    },
    addNote: async (lessonId, atSecond, body) => {
      const who = signedIn();
      notesNow.push({ id: nextId++, person_id: who, lesson_id: Number(lessonId), course_id: lessonRow(lessonId)?.["course_id"], at_second: atSecond, body, created_at: at() });
    },
    editNote: async (noteId, body) => {
      const n = notesNow.find((x) => String(x["id"]) === noteId && x["person_id"] === signedIn());
      if (n !== undefined) n["body"] = body;
    },
    deleteNote: async (noteId) => {
      const n = notesNow.find((x) => String(x["id"]) === noteId && x["person_id"] === signedIn());
      if (n !== undefined) n.deleted = true;
    },
    posts: async (courseId, kind): Promise<Post[]> => {
      const who = signedIn();
      const lessons = new Map((rows["lessons"] ?? []).map((l) => [l["id"], l]));
      const modules = new Map((rows["modules"] ?? []).map((m) => [m["id"], m]));
      const decisions = rows["report_decisions"] ?? [];
      const reports = rows["reports"] ?? [];
      const roles = new Map((rows["class_staff"] ?? []).map((c) => [(rows["staff"] ?? []).find((x) => x["id"] === c["staff_id"])?.["user_id"], c["role"]]));
      return postsNow
        .filter((p) => String(p["course_id"]) === courseId && p["parent_id"] == null && p["room_id"] == null && (kind === "lesson" ? p["lesson_id"] != null : p["lesson_id"] == null))
        .filter((p) => p["hidden"] !== true || p["person_id"] === who)
        .sort((a, b) => String(a["created_at"]).localeCompare(String(b["created_at"])))
        .map((p) => {
          const lesson = lessons.get(p["lesson_id"]);
          const answer = postsNow.find((x) => x["parent_id"] === p["id"]);
          const report = reports.find((r) => r["post_id"] === p["id"]);
          const decision = report === undefined ? undefined : decisions.find((d) => d["report_id"] === report["id"]);
          const unit = lesson === undefined ? undefined : modules.get(lesson["module_id"]);
          return {
            id: String(p["id"]),
            by: p["staff_author"] != null ? (staffNamed(p["staff_author"]) ?? "") : nameOf(p["person_id"]),
            mine: p["person_id"] === who,
            at: String(p["created_at"]),
            lessonId: lesson === undefined ? null : String(lesson["id"]),
            lesson: lesson === undefined ? null : `${(str(unit?.["title"]) ?? "").split(" · ")[0]!} · ${str(lesson["title"]) ?? ""}`,
            body: str(p["body"]) ?? "",
            hidden: p["hidden"] === true ? { reason: str(decision?.["reason"]) } : null,
            answer:
              answer === undefined
                ? null
                : { by: staffNamed(answer["staff_author"]) ?? nameOf(answer["person_id"]), role: (roles.get(answer["staff_author"]) as "teacher" | "assistant" | undefined) ?? null, body: str(answer["body"]) ?? "", at: String(answer["created_at"]) },
          };
        });
    },
    ask: async (courseId, lessonId, body) => {
      const who = signedIn();
      postsNow.push({ id: nextId++, created_at: at(), course_id: Number(courseId), lesson_id: lessonId === null ? null : Number(lessonId), room_id: null, parent_id: null, person_id: who, body, hidden: false });
    },
    reply: async (postId, body) => {
      const who = signedIn();
      const p = postsNow.find((x) => String(x["id"]) === postId);
      postsNow.push({ id: nextId++, created_at: at(), course_id: p?.["course_id"], lesson_id: p?.["lesson_id"] ?? null, room_id: p?.["room_id"] ?? null, parent_id: Number(postId), person_id: who, body, hidden: false });
    },
    report: async () => {
      signedIn();
    },
    rooms: async (): Promise<Room[]> => {
      const who = signedIn();
      const mineRooms = new Set((rows["room_members"] ?? []).filter((m) => m["person_id"] === who).map((m) => m["room_id"]));
      return (rows["rooms"] ?? [])
        .filter((r) => mineRooms.has(r["id"]) && r["open"] !== false)
        .map((r) => ({
          id: String(r["id"]),
          name: str(r["name"]) ?? "",
          members: (rows["room_members"] ?? []).filter((m) => m["room_id"] === r["id"]).length,
          meetingLink: str(r["meeting_link"]),
          posts: postsNow
            .filter((p) => p["room_id"] === r["id"] && p["hidden"] !== true)
            .sort((a, b) => String(a["created_at"]).localeCompare(String(b["created_at"])))
            .map((p) => ({ id: String(p["id"]), by: nameOf(p["person_id"]), at: String(p["created_at"]), body: str(p["body"]) ?? "", mine: p["person_id"] === who })),
        }));
    },
    postToRoom: async (roomId, body) => {
      const who = signedIn();
      const room = (rows["rooms"] ?? []).find((r) => String(r["id"]) === roomId);
      postsNow.push({ id: nextId++, created_at: at(), course_id: room?.["course_id"], lesson_id: null, room_id: Number(roomId), parent_id: null, person_id: who, body, hidden: false });
    },
    conversations: async (): Promise<Conversation[]> => {
      const who = signedIn();
      return conversationsNow
        .filter((c) => c["person_id"] === who)
        .map((c) => {
          const messages = messagesNow.filter((m) => m["conversation_id"] === c["id"]).sort((a, b) => String(a["created_at"]).localeCompare(String(b["created_at"])));
          const staffBy = messages.find((m) => m["from"] === "staff")?.["staff_author"];
          return {
            id: String(c["id"]),
            subject: str(c["subject"]) ?? "",
            // A conversation about no course is with the office, whoever answers it.
            with: staffBy === undefined || c["course_id"] == null ? null : staffNamed(staffBy),
            open: c["state"] !== "closed",
            copiesGuardian: c["copies_guardian"] === true,
            messages: messages.map((m) => ({ id: String(m["id"]), mine: m["from"] === "person", by: m["from"] === "staff" ? staffNamed(m["staff_author"]) : null, body: str(m["body"]) ?? "", at: String(m["created_at"]), read: m["read_at"] != null })),
          };
        })
        .sort((a, b) => (b.messages.at(-1)?.at ?? "").localeCompare(a.messages.at(-1)?.at ?? ""));
    },
    sendMessage: async (conversationId, body) => {
      signedIn();
      messagesNow.push({ id: nextId++, created_at: at(), conversation_id: Number(conversationId), from: "person", body, read_at: null });
    },
    startConversation: async (subject, courseId, body) => {
      const who = signedIn();
      const id = nextId++;
      conversationsNow.push({ id, created_at: at(), person_id: who, course_id: courseId === null ? null : Number(courseId), subject, copies_guardian: people.find((p) => p["id"] === who)?.["minor"] === true, state: "open" });
      messagesNow.push({ id: nextId++, created_at: at(), conversation_id: id, from: "person", body, read_at: null });
      return String(id);
    },
    grades: async (): Promise<CourseGrades[]> => {
      const who = signedIn();
      const mineGrades = (rows["grades"] ?? []).filter((g) => g["person_id"] === who && g["released"] === true);
      const held = [...new Set(enrolmentsOf(who).filter((e) => e["state"] !== "cancelled").map((e) => e["course_id"]))];
      return held
        .map((courseId) => {
          const course = courseOf(String(courseId));
          const cats = (rows["grade_categories"] ?? []).filter((c) => c["course_id"] === courseId).sort((x, y) => (num(x["position"]) ?? 0) - (num(y["position"]) ?? 0));
          const items = (rows["grade_items"] ?? []).filter((i) => i["course_id"] === courseId).sort((x, y) => (num(x["position"]) ?? 0) - (num(y["position"]) ?? 0));
          const waiting = (rows["attempts"] ?? [])
            .filter((t) => t["person_id"] === who && t["course_id"] === courseId && t["essay_waiting"] === true)
            .map((t) => str((rows["assignments"] ?? []).find((a) => a["id"] === t["assignment_id"])?.["title"]) ?? "");
          return {
            courseId: String(courseId),
            title: str(course?.["title"]) ?? "",
            scale: scaleOf(course?.["grade_scale"]),
            passMark: num(course?.["pass_mark"]),
            categories: cats.map((c) => ({ name: str(c["name"]) ?? "", weight: num(c["weight"]) })),
            items: items.map((i) => {
              const g = mineGrades.find((x) => x["grade_item_id"] === i["id"]);
              return { id: String(i["id"]), title: str(i["title"]) ?? "", category: str(cats.find((c) => c["id"] === i["category_id"])?.["name"]), mark: num(g?.["mark"]), outOf: num(i["out_of"]), comment: str(g?.["comment"]) };
            }),
            waiting: [...new Set(waiting)],
          };
        })
        .filter((c) => c.items.length > 0);
    },
    reportCards: async (): Promise<ReportCardView[]> => {
      const who = signedIn();
      return (rows["report_cards"] ?? [])
        .filter((r) => r["person_id"] === who && r["state"] === "published")
        .sort((x, y) => String(y["published_at"]).localeCompare(String(x["published_at"])))
        .map((r) => ({
          id: String(r["id"]),
          title: str(r["title"]) ?? "",
          className: REPORT_CLASS[str(r["title"]) ?? ""] ?? str((rows["classes"] ?? []).find((c) => c["id"] === r["class_id"])?.["name"]),
          scale: scaleOf(r["scale"]),
          passMark: num(r["pass_mark"]),
          lines: (rows["report_card_lines"] ?? [])
            .filter((l) => l["report_card_id"] === r["id"])
            .sort((x, y) => (num(x["position"]) ?? 0) - (num(y["position"]) ?? 0))
            .map((l) => ({ area: str(l["area"]) ?? "", mark: num(l["mark"]), comment: str(l["comment"]) })),
          attendance: num(r["attendance"]),
          comment: str(r["comment"]),
          outcome: str(r["outcome"]),
          teacher: staffNamed(r["teacher"]),
          publishedAt: str(r["published_at"]),
        }));
    },
    checkCertificate: async (code): Promise<CertificateCheck | null> => {
      const c = (rows["certificates"] ?? []).find((x) => String(x["code"]).toUpperCase() === code.trim().toUpperCase());
      if (c === undefined) return null;
      const person = (rows["people"] ?? []).find((p) => p["id"] === c["person_id"]);
      const full = str(person?.["name"]) ?? "";
      const initials = person?.["certificate_name"] !== "full";
      return {
        title: str(c["title"]) ?? "",
        courseTitle: c["course_id"] === null ? null : str(courseOf(String(c["course_id"]))?.["title"]),
        issuedOn: String(c["issued_on"]),
        expiresOn: str(c["expires_on"]),
        revokedAt: str(c["revoked_at"]),
        name: initials ? initialsOf(full) : full,
        initials,
      };
    },
    workList: async (): Promise<WorkItem[]> => {
      const day = new Date(moment()).toISOString().slice(0, 10);
      const a = await port.agenda(addDays(day, -60).slice(0, 10), addDays(day, 120).slice(0, 10));
      return a.items.filter((i): i is WorkItem => i.kind !== "session");
    },
    work: async (assignmentId): Promise<WorkView> => {
      const who = signedIn();
      const a = assignmentRow(assignmentId);
      if (a === undefined || !holds(a["course_id"])) throw new SignInError("other");
      const ext = (rows["extensions"] ?? []).find((x) => x["assignment_id"] === a["id"] && x["person_id"] === who);
      const sub = (rows["submissions"] ?? []).find((x) => x["assignment_id"] === a["id"] && x["person_id"] === who);
      // The mark is the gradebook's, on the course's scale (its grade item's out_of), once released.
      const item = (rows["grade_items"] ?? []).find((g) => g["assignment_id"] === a["id"]);
      const grade = item === undefined ? undefined : (rows["grades"] ?? []).find((g) => g["released"] === true && g["person_id"] === who && g["grade_item_id"] === item["id"]);
      const course = courseOf(String(a["course_id"]));
      return {
        id: assignmentId,
        scale: scaleOf(course?.["grade_scale"]),
        passMark: num(course?.["pass_mark"]),
        courseId: String(a["course_id"]),
        courseTitle: str(course?.["title"]) ?? "",
        title: str(a["title"]) ?? "",
        instructions: str(a["instructions"]),
        dueAt: str(a["due_at"]),
        extension: ext === undefined ? null : { until: String(ext["until"]), state: ext["state"] as "asked" | "granted" | "refused" },
        points: num(a["points"]),
        lateAllowed: a["late_allowed"] === true,
        submission:
          sub === undefined
            ? null
            : { state: sub["state"] as "draft", body: str(sub["body"]) ?? "", savedAt: str(sub["saved_at"]), handedInAt: str(sub["handed_in_at"]), late: sub["late"] === true, files: Array.isArray(sub["files"]) ? (sub["files"] as { name: string }[]).map((f) => f.name) : [] },
        grade: grade === undefined ? null : { mark: num(grade["mark"]), outOf: num(item?.["out_of"]), comment: str(grade["comment"]), by: staffNamed(grade["graded_by"]) },
      };
    },
    saveDraft: async (assignmentId, body) => {
      const who = signedIn();
      const a = assignmentRow(assignmentId)!;
      const sub = (rows["submissions"] ?? []).find((x) => x["assignment_id"] === a["id"] && x["person_id"] === who);
      if (sub !== undefined && sub["state"] !== "draft") throw new Error("handed in");
      const savedAt = at();
      if (sub !== undefined) Object.assign(sub, { body, saved_at: savedAt });
      else rows["submissions"]!.push({ id: nextId++, created_at: savedAt, assignment_id: a["id"], course_id: a["course_id"], person_id: who, state: "draft", body, saved_at: savedAt, handed_in_at: null, late: false });
      return savedAt;
    },
    handIn: async (assignmentId, body, files) => {
      const who = signedIn();
      const a = assignmentRow(assignmentId)!;
      const ext = (rows["extensions"] ?? []).find((x) => x["assignment_id"] === a["id"] && x["person_id"] === who && x["state"] === "granted");
      const due = str(ext?.["until"]) ?? str(a["due_at"]);
      const late = due !== null && at() > due;
      if (late && a["late_allowed"] !== true) throw new Error("closed");
      const sub = (rows["submissions"] ?? []).find((x) => x["assignment_id"] === a["id"] && x["person_id"] === who);
      const now = at();
      const kept = files.length === 0 ? null : files.map((f) => ({ name: typeof f === "string" ? f : f.name }));
      if (sub !== undefined) Object.assign(sub, { body, files: kept, state: "handed_in", handed_in_at: now, late });
      else rows["submissions"]!.push({ id: nextId++, created_at: now, assignment_id: a["id"], course_id: a["course_id"], person_id: who, state: "handed_in", body, files: kept, saved_at: null, handed_in_at: now, late });
      return { late };
    },
    askExtension: async (assignmentId, until) => {
      const who = signedIn();
      const a = assignmentRow(assignmentId)!;
      if ((rows["extensions"] ?? []).some((x) => x["assignment_id"] === a["id"] && x["person_id"] === who)) throw new Error("already asked");
      rows["extensions"]!.push({ id: nextId++, created_at: at(), assignment_id: a["id"], person_id: who, until, state: "asked", decided_by: null });
    },
    peerReview: async (assignmentId): Promise<PeerView> => {
      const who = signedIn();
      const a = assignmentRow(assignmentId);
      if (a === undefined || !holds(a["course_id"])) throw new SignInError("other");
      const rubric = (rows["rubrics"] ?? []).find((r) => r["id"] === a["rubric_id"]);
      const criteria = (Array.isArray(rubric?.["criteria"]) ? rubric["criteria"] : typeof rubric?.["criteria"] === "string" ? JSON.parse(rubric["criteria"] as string) : []) as { name: string; levels: { label: string }[] }[];
      return {
        assignmentId,
        title: str(a["title"]) ?? "",
        endsAt: str(a["peer_ends_at"]),
        items: (rows["peer_assignments"] ?? [])
          .filter((p) => p["assignment_id"] === a["id"] && p["reviewer_id"] === who)
          .map((p) => ({
            id: String(p["id"]),
            body: str((rows["submissions"] ?? []).find((x) => x["id"] === p["submission_id"])?.["body"]) ?? "",
            files: filesOf((rows["submissions"] ?? []).find((x) => x["id"] === p["submission_id"])?.["files"]).map((f, i) => strippedName(f, i)),
            sent: (rows["peer_reviews"] ?? []).some((r) => r["peer_assignment_id"] === p["id"] && r["submitted_at"] != null),
          })),
        questions: criteria.map((c) => ({ text: c.name, levels: c.levels.map((l) => l.label) })),
      };
    },
    sendFeedback: async (peerAssignmentId, answers, improve) => {
      signedIn();
      const p = (rows["peer_assignments"] ?? []).find((x) => String(x["id"]) === peerAssignmentId);
      if (p === undefined) throw new Error("not yours");
      const view = await port.peerReview(String(p["assignment_id"]));
      const feedback = [...view.questions.map((q, i) => `- ${q.text} ${answers[i] ?? ""}`), "", improve].join("\n").trim();
      rows["peer_reviews"]!.push({ id: nextId++, created_at: at(), peer_assignment_id: p["id"], course_id: p["course_id"], feedback, submitted_at: at(), hidden: false });
    },
    quiz: async (assignmentId): Promise<QuizView> => {
      const who = signedIn();
      const a = assignmentRow(assignmentId);
      if (a === undefined || a["kind"] !== "quiz" || !holds(a["course_id"])) throw new SignInError("other");
      const extra = num((rows["class_members"] ?? []).find((m) => m["person_id"] === who && m["left_on"] === null && m["extra_time"] !== null)?.["extra_time"]);
      const base = num(a["minutes"]);
      const qs = questionsOf(a);
      return {
        id: assignmentId,
        courseId: String(a["course_id"]),
        title: str(a["title"]) ?? "",
        minutes: base === null ? null : Math.round(base * (1 + (extra ?? 0) / 100)),
        baseMinutes: base,
        extraTime: extra,
        attempts: num(a["attempts"]) ?? 1,
        taken: attemptsOf(a["id"], who),
        opensAt: str(a["opens_at"]),
        closesAt: str(a["due_at"]),
        reveal: (str(a["reveal"]) ?? "after_close") as QuizView["reveal"],
        teacherMarked: qs === null ? null : qs.filter((q) => q.kind === "essay").map((q) => q.n),
        pool: num(a["pool_draw"]) === null ? null : { draw: num(a["pool_draw"])!, of: QUIZ_POOLS[str(a["title"]) ?? ""] ?? num(a["pool_draw"])! },
      };
    },
    startAttempt: async (assignmentId) => {
      const who = signedIn();
      const q = await port.quiz(assignmentId);
      const now = at();
      if (q.opensAt !== null && now < q.opensAt) return { refused: "not_open", opensAt: q.opensAt };
      if (q.closesAt !== null && now > q.closesAt) return { refused: "closed" };
      const open = q.taken.find((t) => t.state === "open");
      if (open === undefined && q.taken.length >= q.attempts) return { refused: "no_attempts" };
      const a = assignmentRow(assignmentId)!;
      let row = open === undefined ? undefined : (rows["attempts"] ?? []).find((t) => String(t["id"]) === open.id);
      if (row === undefined) {
        const endsAt = q.minutes === null ? null : new Date(moment() + q.minutes * 60_000).toISOString();
        row = { id: nextId++, created_at: now, assignment_id: a["id"], course_id: a["course_id"], person_id: who, n: q.taken.length + 1, started_at: now, ends_at: endsAt, extra_time: q.extraTime, handed_in_at: null, state: "open", score: null, score_of: null, essay_waiting: false };
        rows["attempts"]!.push(row);
      }
      const start: AttemptStart = { attempt: summaryOf(row), questions: questionsOf(a) ?? [], answers: { ...(answersNow.get(String(row["id"])) ?? {}) } };
      return start;
    },
    saveAnswer: async (attemptId, n, value) => {
      signedIn();
      answersNow.set(attemptId, { ...(answersNow.get(attemptId) ?? {}), [n]: value });
    },
    handInAttempt: async (attemptId) => {
      signedIn();
      const row = (rows["attempts"] ?? []).find((t) => String(t["id"]) === attemptId);
      if (row === undefined) throw new Error("no attempt");
      const now = at();
      const late = typeof row["ends_at"] === "string" && now > row["ends_at"];
      const a = assignmentRow(String(row["assignment_id"]));
      // The sample holds no answer keys (LA4 scores on the server): the attempt waits to be scored, unless the demo's
      // world scores it by the server's rule (`opts.scorer`).
      Object.assign(row, { state: "handed_in", handed_in_at: now, essay_waiting: (questionsOf(a!) ?? []).some((q) => q.kind === "essay"), late });
      const scored = opts.scorer?.(String(a?.["title"] ?? ""), answersNow.get(attemptId) ?? {}) ?? null;
      if (scored !== null) Object.assign(row, { state: "scored", score: scored.score, score_of: scored.scoreOf, essay_waiting: scored.waiting });
      return summaryOf(row);
    },
    enrol: async (req): Promise<EnrolDone> => {
      if (mine() === undefined) throw new SignInError("other");
      const open = (courseId: string, way: Holding["way"]) => opened.push({ courseId, way, state: "active", lessonsDone: 0, lessonsOf: null, finishedAt: null });
      switch (req.way) {
        case "free":
          open(req.courseId, "free");
          return { kind: "opened", courseId: req.courseId };
        case "credit":
          open(req.courseId, "credit");
          return { kind: "opened", courseId: req.courseId };
        case "membership":
          open(req.courseId, "membership");
          return { kind: "opened", courseId: req.courseId };
        case "guardian": {
          const g = await port.guardian();
          if (g === null) throw new SignInError("other");
          return { kind: "asked", guardian: g.name };
        }
        case "buy": {
          const offer = offerOf(req.offerId);
          if (offer === undefined) throw new SignInError("other");
          const at = new Date(moment()).toISOString();
          const parts = num(offer["parts"]) ?? 1;
          const price = num(offer["price"]) ?? 0;
          const linked = (rows["offer_courses"] ?? []).filter((l) => l["offer_id"] === offer["id"]).map((l) => String(l["course_id"]));
          for (const c of offer["course_id"] === null ? linked : [String(offer["course_id"])]) open(c, offer["course_id"] === null ? "bundle" : req.parts && parts > 1 ? "parts" : "paid");
          return {
            kind: "paid",
            offerId: req.offerId,
            amount: req.parts && parts > 1 ? Math.round((price / parts) * 100) / 100 : price,
            at,
            startNow: req.startNow,
            // Only digital content started at once gives the right up; a service started at once keeps it.
            withdrawUntil: req.startNow && offer["kind"] === "recorded" ? null : addDays(at, 14),
          };
        }
      }
    },
  };
  return port;
}
