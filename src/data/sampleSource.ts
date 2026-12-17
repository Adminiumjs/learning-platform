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
import type { Application, CodeResult, EnrolDone, Holding, LearnerPort, Me, ModuleId, MyMembership, OutlineModule, Places } from "./port.ts";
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
