/**
 * The promises the roles make that the validator can't see: a teacher or an
 * assistant reaches only their own courses' and classes' rows, an
 * open-teaching instructor never reads a person's contact details (D50), and
 * nobody deletes money, mail or a certificate.
 */
import { describe, expect, it } from "vitest";

import { ROLES } from "./roles.ts";

type Role = { key: string; permissions: string[]; limits?: Record<string, { rows?: Record<string, unknown> }> };
const role = (key: string) => ROLES.find((r) => r.key === key) as unknown as Role;
/** The school's shape a teaching role reads whole; `staff` is read with column limits. */
const SCHOOL_WIDE = new Set(["settings", "staff", "terms", "term_breaks", "year_levels", "programmes", "programme_courses", "offers", "offer_courses", "course_staff", "class_staff"]);

describe("teaching roles reach their own rows only", () => {
  // T19b A1: every table the role holds, not a list of the course and class tables, so a table added to its writes
  // cannot slip past.
  for (const key of ["teacher", "assistant", "instructor"]) {
    it(`${key}: every table it reads, updates or deletes beyond the school's shape is limited to its own rows`, () => {
      const r = role(key);
      const held = [...new Set(r.permissions.map((p) => /^table:@([a-z_]+):(read|update|delete)$/.exec(p)?.[1]).filter((t) => t !== undefined))];
      for (const t of held.filter((x) => !SCHOOL_WIDE.has(x))) {
        for (const action of ["read", "update", "delete"]) {
          if (!r.permissions.includes(`table:@${t}:${action}`)) continue;
          const rows = r.limits?.[t]?.rows?.[action] as { reach?: string } | undefined;
          expect(rows?.reach, `${key} ${action} ${t}`).toBe("own");
        }
      }
    });
  }
  it("teacher and assistant: people, absence notes, guardian links and year moves of their own students only (LA47, T19b A4)", () => {
    for (const key of ["teacher", "assistant"]) {
      const r = role(key);
      for (const t of ["people", "absence_notes", "guardian_links", "year_moves"]) {
        if (!r.permissions.includes(`table:@${t}:read`)) continue;
        expect((r.limits?.[t]?.rows?.["read"] as { reach?: string } | undefined)?.reach, `${key} read ${t}`).toBe("own");
      }
    }
  });
});

describe("what no role may do", () => {
  it("an open-teaching instructor reads nobody's contact details and no people at all (D50)", () => {
    const r = role("instructor");
    expect(r.permissions.filter((p) => p.endsWith(":read_pii"))).toEqual([]);
    expect(r.permissions).not.toContain("table:@people:read");
  });

  it("nobody deletes a purchase, a payment, a withdrawal, a sent e-mail or a certificate", () => {
    for (const r of ROLES as unknown as Role[]) {
      for (const t of ["purchases", "payments", "withdrawals", "outbox", "certificates"]) {
        expect(r.permissions, `${r.key} deletes ${t}`).not.toContain(`table:@${t}:delete`);
      }
    }
  });

  it("only the owner changes the settings and the staff", () => {
    for (const r of ROLES as unknown as Role[]) {
      for (const t of ["settings", "staff"]) {
        for (const a of ["create", "update", "delete"]) expect(r.permissions, `${r.key} ${a} ${t}`).not.toContain(`table:@${t}:${a}`);
      }
    }
  });
});
