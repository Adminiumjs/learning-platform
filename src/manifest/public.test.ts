/**
 * The public entries' fixed filters name values their columns can hold. A
 * filter on a value no row can take returns nothing on every engine, with no
 * error anywhere: the programmes entry asked for "published", a state
 * programmes don't have, and S3 would have listed none (T14 slice 1).
 */
import { describe, expect, it } from "vitest";

import manifest from "../../manifest.json" with { type: "json" };

interface Col { ref: string; type: string; enum?: string[] }
interface Filter { column: string; op: string; value?: unknown }
const tables = new Map((manifest.requiredSchema.tables as { ref: string; columns: Col[] }[]).map((t) => [t.ref, t.columns]));
const entries = manifest.publicAccess as { table: string; filters?: Filter[]; select?: string[] }[];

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
});
