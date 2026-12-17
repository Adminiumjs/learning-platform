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
import type { CodeResult, LearnerPort, Me, ModuleId } from "./port.ts";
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
  };
}
