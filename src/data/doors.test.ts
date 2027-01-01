import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { refFor, SESSION_ONLY, VARIANTS } from "./doors.ts";

const config = (expose: string[], more = {}) => ({ actions: ["read"], expose, filterable: [], searchable: [], orderable: [], writable: [], limit: 200, response: { shape: "wrapped" }, ...more }) as never;

describe("the key's entries, by the app's own names", () => {
  it("a learner's own certificates are never read through the entry that checks one by its code", () => {
    // The order Adminium lists them in: the check first.
    const refs = {
      learning_platform_certificates_unlocked: config(["title", "course_id", "holder_name", "issued_on", "expires_on", "revoked_at"], { unlock: true }),
      learning_platform_certificates_verified: config(["id", "code", "course_id", "title", "issued_on", "expires_on", "revoked_at", "revoked_reason"]),
    };
    expect(refFor(refs, "certificates", "read")).toBe("learning_platform_certificates_verified");
    expect(refFor(refs, "certificates#check", "read")).toBe("learning_platform_certificates_unlocked");
  });
  it("a table with more than one entry to read says which is which", () => {
    // The ones only a session reads are named by hand (`publicLive.ts`).
    const { publicAccess } = JSON.parse(readFileSync("manifest.json", "utf8")) as { publicAccess: { table: string; methods: string[]; select: string[] }[] };
    const shown = new Map<string, Set<string>>();
    for (const e of publicAccess) if (e.methods.includes("GET")) shown.set(e.table, (shown.get(e.table) ?? new Set()).add([...e.select].sort().join()));
    expect([...shown].filter(([table, kinds]) => kinds.size > 1 && !SESSION_ONLY.has(table) && VARIANTS[table] === undefined).map(([table]) => table)).toEqual([]);
  });
});
