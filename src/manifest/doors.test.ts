import { describe, expect, it } from "vitest";

import { buildManifest } from "./build.ts";
import { DOORS, WAIT_REASONS } from "./doors.ts";

const manifest = buildManifest() as { publicAccess: { table: string; methods: string[] }[] };

describe("the customer side's doors", () => {
  it("lists every door the comps draw", () => {
    expect(DOORS).toHaveLength(85);
    expect(new Set(DOORS.map((d) => `${d.group}/${d.name}`)).size).toBe(85);
  });

  it("serves each door it says it serves with a public entry", () => {
    for (const door of DOORS) {
      if (!("table" in door)) continue;
      const found = manifest.publicAccess.some((e) => e.table === door.table && e.methods.includes(door.method));
      expect(found, `${door.name}: ${door.method} ${door.table}`).toBe(true);
    }
  });

  it("names a known reason for each door that waits", () => {
    for (const door of DOORS) if ("waits" in door) for (const w of door.waits) expect(WAIT_REASONS, door.name).toContain(w);
  });

  it("stays under the engine's cap of 64 entries (LA15 raises it)", () => {
    expect(manifest.publicAccess.length).toBeLessThanOrEqual(64);
  });
});
