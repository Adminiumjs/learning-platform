/**
 * PLAN 92 T19b, engine-free: the manifest shapes behind the attacker review's findings
 * (`workplan/92-t19b/findings.md`). Each test asserts the secure shape, so it fails while the finding stands.
 */
import { describe, expect, it } from "vitest";

import { courseSources } from "./gates.ts";
import { ROLES } from "./roles.ts";
import { TABLES } from "./tables.ts";
import { OPENED_ELSEWHERE, WAYS } from "./tables/access.ts";

type Limits = Record<string, { rows?: Record<string, unknown>; readable?: string[]; writableFrom?: Record<string, unknown[]> }>;
type Role = { key: string; permissions: string[]; limits?: Limits };
const role = (key: string) => ROLES.find((r) => r.key === key) as unknown as Role;
const tablesOf = (r: Role, actions: string[]) => [...new Set(r.permissions.map((p) => /^table:@([a-z_]+):([a-z_]+)$/.exec(p)).filter((m) => m !== null && actions.includes(m[2]!)).map((m) => m![1]!))];

/** The school's shape a teaching role reads whole: nobody's personal rows. */
const SCHOOL_WIDE = new Set(["settings", "terms", "term_breaks", "year_levels", "programmes", "programme_courses", "offers", "offer_courses", "course_staff", "class_staff"]);

describe("T19b: a teaching role reaches its own rows, or the school's shape, nothing else", () => {
  for (const key of ["teacher", "assistant", "instructor"]) {
    it(`${key}: every table it reads or writes beyond the school's shape is limited to its own rows`, () => {
      const r = role(key);
      const open = tablesOf(r, ["read", "create", "update", "delete"])
        .filter((t) => !SCHOOL_WIDE.has(t))
        .filter((t) => ["read", "update", "delete"].some((a) => r.permissions.includes(`table:@${t}:${a}`) && r.limits?.[t]?.rows?.[a] === undefined))
        // `staff` read whole (its columns limited) is the next tests'.
        .filter((t) => t !== "staff");
      expect(open).toEqual([]);
    });
  }

  // A4: the app's half (`people.note` personal, `readable` on people) and the engine's reach (LA47).
  it("teacher and assistant: the people they read are named only, never an office note, a birth date or an address (A4, LA47)", () => {
    for (const key of ["teacher", "assistant"]) {
      const readable = role(key).limits?.["people"]?.readable;
      expect(readable, `${key} reads people`).toBeDefined();
      for (const column of ["note", "birth_date", "email", "bounced_at"]) expect(readable, `${key} reads people.${column}`).not.toContain(column);
    }
  });

  it("teacher and assistant: another member of staff's pay is not theirs to read", () => {
    for (const key of ["teacher", "assistant"]) {
      const readable = role(key).limits?.["staff"]?.readable;
      expect(readable, `${key} reads staff`).toBeDefined();
      for (const column of ["payout_note", "tax_data_at"]) expect(readable, `${key} reads staff.${column}`).not.toContain(column);
    }
  });

  it("an instructor's edits reach a course only before it is published (D50: an edit after approval goes back to review)", () => {
    const from = role("instructor").limits?.["courses"]?.writableFrom?.["state"];
    expect(from, "instructor courses writableFrom.state").toBeDefined();
    expect(from).not.toContain("published");
  });
});

describe("T19b: finance reads money", () => {
  it("finance reads no grade, absence note, handed-in work, attendance or report card", () => {
    const reads = tablesOf(role("finance"), ["read"]);
    expect(reads.filter((t) => ["grades", "absence_notes", "submissions", "attempts", "attendance", "report_cards", "report_card_lines", "notes", "progress"].includes(t))).toEqual([]);
    // Who a student's guardians are, to bill one of them, and nothing of how the link was checked.
    expect((role("finance") as unknown as { limits: Record<string, unknown> }).limits["guardian_links"]).toEqual({ readable: ["id", "guardian_id", "student_id", "state"] });
  });
});

describe("T19b: a learner's own notes (tables/access.ts: \"Theirs alone: no staff role reads or writes it\")", () => {
  it("no staff role reads or writes a learner's lesson notes", () => {
    const holders = (ROLES as unknown as Role[]).filter((r) => tablesOf(r, ["read", "create", "update", "delete"]).includes("notes")).map((r) => r.key);
    expect(holders).toEqual([]);
  });
});

describe("T19b: the lesson gate (T19a F8, manifest-dependent)", () => {
  it("the enrolment way in leaves a credit's enrolments out: the credit row (course_unlocks) opens those", () => {
    const enrolments = courseSources("course_id").find((s) => s.table === "enrolments")!;
    expect(enrolments.where).toContainEqual({ column: "opens_alone", in: [1] });
    expect(OPENED_ELSEWHERE).toContain("credit");
    const formula = JSON.stringify(TABLES.find((table) => table.ref === "enrolments")!.columns.find((c) => c.ref === "opens_alone")!.rules);
    for (const way of Object.keys(WAYS)) expect(formula.includes(`"${way}"`), way).toBe(!OPENED_ELSEWHERE.includes(way));
  });
});
