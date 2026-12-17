/**
 * The Tessera sample as a read-only source (the sample build only).
 *
 * The same rows Adminium holds once the sample is added (`resolveSample`, from
 * `seeds/learning-platform.sample.json` and the manifest), at the comps' moment:
 * Tue 13 Oct 2026, 09:20 Lisbon. T17 turns this into the demo world (writes, the
 * card, the clock); here it only reads, and its sign-in stands in for the
 * e-mail: any sample address, then the code `482917` (S6's board).
 */
import manifest from "../../manifest.json" with { type: "json" };
import { buildSample, SAMPLE_MOMENT } from "./sample.ts";
import { resolveSample, type ManifestTables, type ResolvedRow } from "./sample-sql.ts";
import { catalogueOf, type CatalogueRows, type CourseExtras } from "./catalogue.ts";
import type { Agenda, AgendaItem, Application, ClassChange, CodeResult, Conversation, EnrolDone, Holding, LearnerPort, LessonNote, LessonStep, LessonView, LiveSession, Me, ModuleId, MyMembership, OutlineModule, Places, Post, Room } from "./port.ts";
import { schoolOf } from "./schoolRow.ts";
import { SignInError } from "./port.ts";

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
    quiz: { title: "Meeting phrases", questions: 5, minutes: 4, by: "Daniel" },
    materials: [{ name: "Unit 5 phrases.pdf", url: null }],
  },
};

/** The code the sample's teacher shows on screen in session 9 (S16). */
export const SAMPLE_SESSION_CODE = "7QK4";

/** The last day of this month, `YYYY-MM-DD`: a sample membership's paid-through day. */
const monthEnd = (now: Date): string => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
const addDays = (iso: string, n: number): string => new Date(Date.parse(iso) + n * 86_400_000).toISOString();

export function sampleSource(opts: SampleSourceOptions = {}): LearnerPort & { readonly signedInAs: string | null } {
  const rows = opts.rows ?? sampleRows();
  const people = rows["people"] ?? [];
  const byEmail = (email: string) => people.find((p) => String(p["email"]).toLowerCase() === email.trim().toLowerCase());
  const yearClasses = new Set((rows["classes"] ?? []).filter((c) => c["year_level_id"] !== null).map((c) => c["id"]));
  const inSchool = (personId: unknown) => (rows["class_members"] ?? []).some((m) => m["person_id"] === personId && yearClasses.has(m["class_id"]));
  let session: string | null = opts.as ?? null;
  let pending: string | null = null;
  let tries = 5;
  const ageConfirmed = new Set<string>();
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
  const at = () => new Date(SAMPLE_MOMENT).toISOString();
  const nameOf = (personId: unknown) => str(people.find((p) => p["id"] === personId)?.["name"]) ?? "";
  const staffNamed = (user: unknown) => str((rows["staff"] ?? []).find((x) => x["user_id"] === user)?.["name"]);
  const lessonRow = (id: string) => (rows["lessons"] ?? []).find((l) => String(l["id"]) === id);
  const holds = (courseId: unknown) => {
    const who = mine();
    return who !== undefined && (enrolmentsOf(who).some((e) => e["course_id"] === courseId && e["state"] !== "ended") || opened.some((h) => h.courseId === String(courseId)));
  };
  const progressOf = (lessonId: unknown) => (rows["progress"] ?? []).find((p) => p["person_id"] === mine() && p["lesson_id"] === lessonId);
  const isDone = (lessonId: unknown) => doneNow.get(String(lessonId)) ?? (progressOf(lessonId)?.["completed_at"] != null || progressOf(lessonId)?.["marked_done_at"] != null);
  const signedIn = () => {
    if (mine() === undefined) throw new SignInError("other");
    return mine()!;
  };
  const ownEmail = () => (session === null ? undefined : String(byEmail(session)?.["email"] ?? "").toLowerCase());
  const courseOf = (id: string) => (rows["courses"] ?? []).find((c) => String(c["id"]) === id);
  const offerOf = (id: string) => (rows["offers"] ?? []).find((o) => String(o["id"]) === id);
  const enrolmentsOf = (who: unknown) => (rows["enrolments"] ?? []).filter((e) => e["person_id"] === who);

  const port: LearnerPort & { readonly signedInAs: string | null } = {
    source: "sample",
    now: () => SAMPLE_MOMENT,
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
        minor: row["minor"] === true,
        inSchool: inSchool(row["id"]),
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
    confirmAge: async () => {
      if (session !== null) ageConfirmed.add(session);
    },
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
          lessonsOf: num(e["lessons_of"]),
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
    memberships: async (): Promise<MyMembership[]> => {
      const who = mine();
      const planName = SAMPLE_MEMBERS[ownEmail() ?? ""];
      const plan = (rows["membership_plans"] ?? []).find((p) => p["name"] === planName);
      if (who === undefined || plan === undefined) return [];
      const used = [...enrolmentsOf(who), ...opened.map((h) => ({ way: h.way, state: h.state }))].filter((e) => e["way"] === "credit" && e["state"] !== "ended").length;
      const until = monthEnd(new Date(SAMPLE_MOMENT));
      return [{ id: "m1", planId: String(plan["id"]), current: true, ending: false, paidThrough: until, endsAt: null, creditsLeft: Math.max(0, (num(plan["credits"]) ?? 0) - used) }];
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
        .map((c) => ({ courseId: c["course_id"] === null ? null : String(c["course_id"]), title: str(c["title"]) ?? "", issuedOn: String(c["issued_on"]), code: str(c["code"]), revoked: c["revoked_at"] !== null }));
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
        video: video === undefined ? null : { seconds: num(video["seconds"]), url: str(video["link"]) ?? str(video["file"]), captions: str(video["captions_language"]) },
        files: media.filter((m) => m["kind"] === "file").map((m) => ({ name: (str(m["file"]) ?? str(m["link"]) ?? "").split("/").pop() ?? "", url: str(m["link"]) ?? str(m["file"]) })),
        transcript: str(media.find((m) => m["kind"] === "captions")?.["file"]) ?? null,
        position: positionNow.get(lessonId) ?? num(progressOf(l["id"])?.["position"]) ?? 0,
        done: isDone(l["id"]),
        opensAt: lockedAt(l),
        needs: needsOf(l),
        previousId: i > 0 ? String(courseLessons[i - 1]!["id"]) : null,
        nextId: i >= 0 && i < courseLessons.length - 1 ? String(courseLessons[i + 1]!["id"]) : null,
      };
    },
    savePosition: async (lessonId, seconds) => {
      signedIn();
      positionNow.set(lessonId, Math.max(0, Math.round(seconds)));
    },
    markDone: async (lessonId, done) => {
      signedIn();
      doneNow.set(lessonId, done);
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
    enrol: async (req): Promise<EnrolDone> => {
      if (mine() === undefined) throw new SignInError("other");
      const open = (courseId: string, way: Holding["way"]) => opened.push({ courseId, way, state: "active", lessonsDone: 0, lessonsOf: null });
      switch (req.way) {
        case "free":
          open(req.courseId, "free");
          return { kind: "opened", courseId: req.courseId };
        case "credit":
          open(req.courseId, "credit");
          return { kind: "opened", courseId: req.courseId };
        case "guardian": {
          const g = await port.guardian();
          if (g === null) throw new SignInError("other");
          return { kind: "asked", guardian: g.name };
        }
        case "buy": {
          const offer = offerOf(req.offerId);
          if (offer === undefined) throw new SignInError("other");
          const at = new Date(SAMPLE_MOMENT).toISOString();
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
            withdrawUntil: req.startNow ? null : addDays(at, 14),
          };
        }
      }
    },
  };
  return port;
}
