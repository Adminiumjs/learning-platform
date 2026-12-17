import { describe, expect, it } from "vitest";

import manifest from "../../manifest.json" with { type: "json" };
import { COLUMN_KINDS, normalise } from "./columns.ts";

const KIND: Record<string, string> = { int: "n", decimal: "n", money: "n", fk: "n", bool: "b", json: "j", date: "d", timestamptz: "t" };

describe("the staff side's column kinds", () => {
  it("match manifest.json, table by table", () => {
    const fromManifest: Record<string, Record<string, string>> = {};
    for (const t of (manifest as unknown as { requiredSchema: { tables: { ref: string; columns: { ref: string; type: string }[] }[] } }).requiredSchema.tables) {
      const o: Record<string, string> = {};
      for (const c of t.columns) if (KIND[c.type] !== undefined) o[c.ref] = KIND[c.type]!;
      fromManifest[t.ref] = o;
    }
    expect(COLUMN_KINDS).toEqual(fromManifest);
  });
  it("read every engine's answer the same way", () => {
    expect(normalise("payments", { amount: "89.00", refunded: "0", paid_at: "2026-06-02T09:00:00.000Z" })).toMatchObject({ amount: 89, refunded: 0 });
    expect(normalise("courses", { open: 1, free_signup: 0 })).toMatchObject({ open: true, free_signup: false });
    expect(normalise("terms", { starts_on: "2026-09-14T00:00:00.000Z" })).toMatchObject({ starts_on: "2026-09-14" });
  });
});
