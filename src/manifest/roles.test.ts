/**
 * The promises the roles make that the validator can't see: a teacher or an
 * assistant reaches only their own courses' and classes' rows, an
 * open-teaching instructor never reads a person's contact details (D50), and
 * nobody deletes money, mail or a certificate.
 */
import { describe, expect, it } from "vitest";

import { ONLY_A_START, ROLES } from "./roles.ts";
import { TABLES } from "./tables.ts";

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

  it("finance sends an invoice's e-mail again, approves or skips its reminders, and changes no other message", () => {
    const finance = ROLES.find((r) => r.key === "finance") as unknown as { permissions: string[]; limits: Record<string, unknown> };
    expect(finance.permissions).toContain("table:@outbox:update");
    expect(finance.permissions).not.toContain("table:@outbox:create");
    expect(finance.limits["outbox"]).toEqual({
      writable: ["status", "to_address"],
      writableValues: { status: ["queued", "skipped"] },
      writableFrom: { status: ["failed", "held"], kind: ["invoice-sent", "invoice-rung-1", "invoice-rung-2", "invoice-rung-3", "payment-receipt"] },
    });
    for (const key of ["teacher", "assistant", "instructor", "office"]) expect(role(key).permissions, key).not.toContain("table:@outbox:update");
  });

  it("finance and the head read whom an invoice was made out to; the office sees it masked", () => {
    expect((ROLES as unknown as Role[]).filter((r) => r.permissions.includes("table:@fee_invoices:read_pii")).map((r) => r.key)).toEqual(["finance", "head"]);
  });

  it("only the owner changes the settings and the staff", () => {
    for (const r of ROLES as unknown as Role[]) {
      for (const t of ["settings", "staff"]) {
        for (const a of ["create", "update", "delete"]) expect(r.permissions, `${r.key} ${a} ${t}`).not.toContain(`table:@${t}:${a}`);
      }
    }
  });
});

describe("what Adminium works out, nobody writes", () => {
  // A copy kept in step is not a lock (`copy.mode: "always"`): a copied short name (LA39) or a course's state on its
  // lessons (T19b A6) stays Adminium's only if no role may write it.
  it("every role that updates a table with a copy names what it writes, and never a copy, formula, rollup or stamp", () => {
    const workedOut = (table: string, column: string) =>
      ONLY_A_START[table]?.includes(column) !== true &&
      Object.keys((TABLES.find((t) => t.ref === table)?.columns.find((c) => c.ref === column)?.rules ?? {}) as Record<string, unknown>).some((r) => ["copy", "formula", "rollup", "stamp"].includes(r));
    const copied = TABLES.filter((t) => t.columns.some((c) => ((c.rules ?? {}) as Record<string, unknown>)["copy"] !== undefined)).map((t) => t.ref);
    for (const r of ROLES as unknown as { key: string; permissions: string[]; limits?: Record<string, { writable?: string[] }> }[]) {
      for (const t of copied) if (r.permissions.includes(`table:@${t}:update`)) expect(r.limits?.[t]?.writable, `${r.key} ${t}`).toBeDefined();
      for (const [t, l] of Object.entries(r.limits ?? {})) for (const c of l.writable ?? []) expect(workedOut(t, c), `${r.key} writes ${t}.${c}`).toBe(false);
    }
  });
});
