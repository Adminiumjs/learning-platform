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
import { buildSample } from "./sample.ts";
import { resolveSample, type ManifestTables, type ResolvedRow } from "./sample-sql.ts";
import { catalogueOf, type CatalogueRows, type CourseExtras } from "./catalogue.ts";
import type { Application, CodeResult, Holding, LearnerPort, Me, ModuleId, OutlineModule } from "./port.ts";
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

  return {
    source: "sample",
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
      return (rows["enrolments"] ?? [])
        .filter((e) => e["person_id"] === who)
        .map((e) => ({
          courseId: String(e["course_id"]),
          way: e["way"] as Holding["way"],
          state: e["state"] as Holding["state"],
          lessonsDone: num(e["lessons_done"]),
          lessonsOf: num(e["lessons_of"]),
        }));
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
  };
}
