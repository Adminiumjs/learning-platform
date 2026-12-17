/**
 * The public entries' fixed filters name values their columns can hold. A
 * filter on a value no row can take returns nothing on every engine, with no
 * error anywhere: the programmes entry asked for "published", a state
 * programmes don't have, and S3 would have listed none (T14 slice 1). A
 * default on a value the column can't hold refuses every write: a learner's
 * reply defaulted to "student", a sender messages don't have (T14 slice 4).
 */
import { describe, expect, it } from "vitest";

import manifest from "../../manifest.json" with { type: "json" };

interface Col { ref: string; type: string; enum?: string[] }
interface Filter { column: string; op: string; value?: unknown }
const tables = new Map((manifest.requiredSchema.tables as { ref: string; columns: Col[] }[]).map((t) => [t.ref, t.columns]));
const entries = manifest.publicAccess as { table: string; filters?: Filter[]; select?: string[]; defaults?: Record<string, unknown>; writable?: string[] }[];

describe("public entries", () => {
  it("filter on columns their table has", () => {
    for (const e of entries) for (const f of e.filters ?? []) expect(tables.get(e.table)?.some((c) => c.ref === f.column), `${e.table}.${f.column}`).toBe(true);
  });
  it("filter a choice column only on values it can hold", () => {
    for (const e of entries)
      for (const f of e.filters ?? []) {
        const col = tables.get(e.table)?.find((c) => c.ref === f.column);
        if (col?.enum === undefined || (f.op !== "eq" && f.op !== "in" && f.op !== "neq")) continue;
        const values = Array.isArray(f.value) ? f.value : [f.value];
        for (const v of values) expect(col.enum, `${e.table}.${f.column} = ${String(v)}`).toContain(v);
      }
  });
  it("select only columns their table has", () => {
    for (const e of entries) for (const c of e.select ?? []) expect(tables.get(e.table)?.some((x) => x.ref === c) || c === "id", `${e.table}.${c}`).toBe(true);
  });
  it("default a choice column only to values it can hold, and only columns the table has", () => {
    for (const e of entries)
      for (const [column, v] of Object.entries(e.defaults ?? {})) {
        const col = tables.get(e.table)?.find((c) => c.ref === column);
        expect(col, `${e.table}.${column}`).toBeDefined();
        if (col?.enum !== undefined) expect(col.enum, `${e.table}.${column} = ${String(v)}`).toContain(v);
      }
  });
  it("write only columns their table has", () => {
    for (const e of entries) for (const c of e.writable ?? []) expect(tables.get(e.table)?.some((x) => x.ref === c), `${e.table}.${c}`).toBe(true);
  });
});
