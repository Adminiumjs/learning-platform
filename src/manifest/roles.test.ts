/**
 * The promises the roles make that the validator can't see: a teacher or an
 * assistant reaches only their own courses' and classes' rows, an
 * open-teaching instructor never reads a person's contact details (D50), and
 * nobody deletes money, mail or a certificate.
 */
import { describe, expect, it } from "vitest";

import { CLASS_ROWS, COURSE_ROWS } from "./belongs.ts";
import { ROLES } from "./roles.ts";

type Role = { key: string; permissions: string[]; limits?: Record<string, { rows?: Record<string, unknown> }> };
const role = (key: string) => ROLES.find((r) => r.key === key) as unknown as Role;
const OWN_TABLES = [...COURSE_ROWS, ...CLASS_ROWS, "courses", "classes"];

describe("teaching roles reach their own rows only", () => {
  for (const key of ["teacher", "assistant", "instructor"]) {
    it(`${key}: every course or class table it reads, updates or deletes is limited to its own rows`, () => {
      const r = role(key);
      for (const t of OWN_TABLES) {
        for (const action of ["read", "update", "delete"]) {
          if (!r.permissions.includes(`table:@${t}:${action}`)) continue;
          expect(r.limits?.[t]?.rows?.[action], `${key} ${action} ${t}`).toEqual({ reach: "own" });
        }
      }
    });
  }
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
