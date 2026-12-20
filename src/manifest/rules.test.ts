/**
 * The plan's four promises about who may open what (plan 92 §12), held where the app can hold them: in the manifest
 * and the sample. Each promise the engine keeps once an ask is built is written here as a `todo` naming that ask, so
 * the list of what is still owed is the test run's own.
 *
 *   D43  a gate's source column is one no public entry writes: paid and programme sources are written by the payments
 *        engine or staff with an enrol right; a credit unlock only against the person's own current membership.
 *   D44  the answer key: never in a definition, door, export or sample; a quiz's score is the engine's.
 *   D45  guardian links: active only with both proofs; paying, approving or an import never activates one.
 *   D52  a guardian's or a token's session never holds a course.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { validateManifest } from "@adminiumjs/manifest";

import { buildManifest } from "./build.ts";
import { LESSON_GATE } from "./gates.ts";

interface Entry { table: string; methods: string[]; writable?: string[]; defaults?: Record<string, unknown>; identity?: unknown }
const manifest = buildManifest() as { publicAccess: Entry[]; requiredSchema: { tables: { ref: string; columns: { ref: string }[] }[] } };
const writers = manifest.publicAccess.filter((e) => e.methods.some((m) => m !== "GET"));
/** Every column a public entry of the app writes, or sets by default, as `table.column`. */
const written = new Set(writers.flatMap((e) => [...(e.writable ?? []), ...Object.keys(e.defaults ?? {})].map((c) => `${e.table}.${c}`)));
const columnsOf = (table: string) => manifest.requiredSchema.tables.find((t) => t.ref === table)!.columns.map((c) => c.ref);

/** The tables a gate reads a holding from (plan §4.2, `gates.ts`): every column is a source. */
const SOURCE_TABLES = ["enrolments", "course_unlocks", "class_members", "class_releases", "seats", "memberships", "membership_periods", "purchases", "payments", "offer_courses", "offers", "lesson_prerequisites"];

describe("D43: no public entry writes a gate's source", () => {
  it("no entry writes any column of a source table, but the purchase door's create of a purchase that opens nothing until paid", () => {
    // The purchase door (S5) makes a waiting purchase: every source on purchases asks for `paid_at`, which a payment
    // stamps and no page writes, so what a page made holds nothing (Adminium's guard, `holdsSourceIssues`).
    const allowed = new Set(["purchases.offer_id", "purchases.start_now", "purchases.buyer_country", "purchases.legal_version", "purchases.referral_id"]);
    for (const table of SOURCE_TABLES) for (const column of columnsOf(table)) expect(written.has(`${table}.${column}`) && !allowed.has(`${table}.${column}`), `${table}.${column}`).toBe(false);
    const purchases = manifest.requiredSchema.tables.find((t) => t.ref === "purchases")!.columns as { ref: string; nullable?: boolean; rules?: { stamp?: unknown } }[];
    expect(purchases.find((c) => c.ref === "paid_at")?.rules?.stamp).toBeDefined();
    expect(written.has("purchases.paid_at")).toBe(false);
  });

  it("a seat holder's row is written only through the seats door, and only its purchase and address (LA6)", () => {
    const writers = manifest.publicAccess.filter((e) => e.table === "seat_holders" && e.methods.some((m) => m !== "GET")) as (Entry & { seats?: unknown })[];
    expect(writers.length).toBe(1);
    expect(writers[0]!.seats).toBeDefined();
    expect([...(writers[0]!.writable ?? [])].sort()).toEqual(["email", "seat_id"]);
  });

  it("no entry writes a lesson's completion, which counts for a certificate and for money (D46): the server stamps it", () => {
    for (const column of ["completed_at", "completed_by", "reached", "minutes", "course_id", "person_id"]) expect(written.has(`progress.${column}`), `progress.${column}`).toBe(false);
    const progress = manifest.requiredSchema.tables.find((t) => t.ref === "progress")!.columns as { ref: string; rules?: { stamp?: unknown; formula?: unknown } }[];
    expect(progress.find((c) => c.ref === "completed_at")?.rules?.stamp).toBeDefined();
    expect(progress.find((c) => c.ref === "reached")?.rules?.formula).toBeDefined();
  });

  it("Adminium's validator refuses a public entry that writes a gate's source column (LA1's install check; the contract proves the install refuses it too)", () => {
    const forged = structuredClone(buildManifest()) as { publicAccess: unknown[] };
    forged.publicAccess.push({ table: "enrolments", methods: ["POST"], select: ["id"], writable: ["course_id", "state"], claimedBy: { table: "people", column: "person_id" }, level: "verified" });
    const result = validateManifest(forged);
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.issues.map((i) => i.message).join("\n")).toContain('"enrolments.state" is read by the holds of publicAccess');
  });

  it("a credit unlock opens its course only while the person's own membership is current and it is not recalled (LA1, M9, D35)", () => {
    const unlocks = LESSON_GATE.rows.find((r) => r.table === "course_unlocks")!;
    expect(unlocks.where).toEqual([{ column: "recalled_at", empty: true }, { column: "membership_id", member: { table: "memberships" } }]);
  });
});

describe("D44: the answer key", () => {
  it("no entry writes a quiz attempt or its score: the score is the engine's (LA5)", () => {
    for (const column of columnsOf("attempts")) expect(written.has(`attempts.${column}`), `attempts.${column}`).toBe(false);
  });

  it("no key is in the manifest or the sample", () => {
    const root = fileURLToPath(new URL("../..", import.meta.url));
    for (const file of ["manifest.json", "seeds/learning-platform.sample.json"]) expect(readFileSync(`${root}${file}`, "utf8"), file).not.toMatch(/QUIZ_KEYS|"key":\s*\{\s*"(single|multiple|short)"/);
  });

  it("a go is the quiz door's alone (LA4, Forms' quiz forms): the attempts table's `quiz` word, behind the quizzes feature, and no entry reads its score", () => {
    const attempts = manifest.requiredSchema.tables.find((t) => t.ref === "attempts") as unknown as { quiz?: Record<string, unknown> };
    expect(attempts.quiz).toMatchObject({ by: { addOn: "forms" }, needs: "quizzes", host: "assignment_id", form: "form_id", person: "person_id", score: "score", copyHash: "copy_hash", staffMoves: ["graded", "void"] });
    const reads = manifest.publicAccess.filter((e) => e.table === "attempts").flatMap((e) => (e as { select?: string[] }).select ?? []);
    for (const column of ["score", "score_of", "copy_hash", "answers", "passed"]) expect(reads, column).not.toContain(column);
    // The forms door serving no quiz, and the questions leaving only through the quiz door: the quiz contract proves it.
  });
});

describe("D45: guardian links", () => {
  it("no entry writes a guardian link, its proofs or its state: the office and the proofs do", () => {
    for (const column of columnsOf("guardian_links")) expect(written.has(`guardian_links.${column}`), `guardian_links.${column}`).toBe(false);
  });

  it("a link is active only with the guardian's proved mailbox and the student's accept or the office's check (LA10)", () => {
    const identity = manifest.publicAccess.find((e) => e.table === "people" && e.identity === undefined && (e as { guardians?: unknown }).guardians !== undefined) as unknown as { guardians: Record<string, unknown> };
    expect(identity.guardians).toMatchObject({
      table: "guardian_links",
      state: { column: "state", active: "active", ended: "ended" },
      proofs: { guardian: "guardian_proved_at", student: "student_accepted_at", office: "office_confirmed_at" },
      minor: "minor",
    });
  });
  it("an invited link reaches nothing of the student: reach is Adminium's, read live; the contract proves it (LA10)", () => {
    // Every entry a guardian reads for a student says so; none of them is a gate, and none writes a link.
    const forGuardians = manifest.publicAccess.filter((e) => (e as { guardian?: unknown }).guardian !== undefined);
    expect(forGuardians.map((e) => e.table).sort()).toEqual(["absence_notes", "approvals", "attendance", "class_members", "grades", "report_cards"]);
  });
});

describe("D52: a guardian's or a token's session holds no course", () => {
  it("a guardian session reads the linked student's tabs and never a lesson: no gated entry answers for a guardian (LA10, LA1)", () => {
    for (const e of manifest.publicAccess as (Entry & { holds?: unknown; guardian?: unknown })[]) if (e.holds !== undefined) expect(e.guardian, e.table).toBeUndefined();
  });
  it("a session from a link token never counts as holding a course: every gate asks a verified session of the person (LA1)", () => {
    for (const e of manifest.publicAccess as (Entry & { holds?: unknown; level?: string; unlockBy?: unknown })[]) {
      if (e.holds === undefined) continue;
      expect([e.table, e.level, e.unlockBy]).toEqual([e.table, "verified", undefined]);
    }
  });
});
