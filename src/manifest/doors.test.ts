import { describe, expect, it } from "vitest";

import { buildManifest } from "./build.ts";
import { DOORS, STAFF_DOORS, STAFF_SCREENS, STAFF_WAIT_REASONS, WAIT_REASONS } from "./doors.ts";
import { ROLES } from "./roles.ts";

const manifest = buildManifest() as { publicAccess: { table: string; methods: string[] }[] };

describe("the customer side's doors", () => {
  it("lists every door the comps draw", () => {
    expect(DOORS).toHaveLength(87);
    expect(new Set(DOORS.map((d) => `${d.group}/${d.name}`)).size).toBe(87);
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

  it("stays under the engine's cap of 128 entries (LA15)", () => {
    expect(manifest.publicAccess.length).toBeLessThanOrEqual(128);
  });
});

describe("the staff side's doors (O1–O11)", () => {
  const roles = new Map(ROLES.map((r) => [r.key, new Set<string>(r.permissions)]));
  const holds = (role: string, permission: string) => roles.get(role)?.has(permission) ?? false;

  it("has doors on every screen, used only by who has the screen in their menu", () => {
    for (const [screen, { roles: who }] of Object.entries(STAFF_SCREENS)) {
      const doors = STAFF_DOORS.filter((d) => d.screen === screen);
      expect(doors.length, screen).toBeGreaterThan(0);
      for (const d of doors) for (const r of d.roles) expect(who, `${screen} ${d.name}`).toContain(r);
    }
    expect(new Set(STAFF_DOORS.map((d) => `${d.screen}/${d.name}`)).size).toBe(STAFF_DOORS.length);
  });

  it("serves each table door with the grant of every role that uses it", () => {
    for (const d of STAFF_DOORS) {
      if (!("table" in d)) continue;
      for (const r of d.roles.filter((x) => x !== "owner")) expect(holds(r, `table:@${d.table}:${d.action}`), `${d.screen} ${d.name}: ${r}`).toBe(true);
    }
  });

  it("keeps the owner's writes the owner's: no other role of the screen holds them", () => {
    for (const d of STAFF_DOORS) {
      if (!("table" in d) || d.only !== true) continue;
      for (const r of ["office", "finance", "head", "instructor", "teacher", "assistant"]) expect(holds(r, `table:@${d.table}:${d.action}`), `${d.screen} ${d.name}: ${r}`).toBe(false);
    }
  });

  it("grants the engine permission an engine door checks", () => {
    for (const d of STAFF_DOORS) {
      if (!("engine" in d) || d.permission === undefined) continue;
      for (const r of d.roles.filter((x) => x !== "owner")) expect(holds(r, d.permission), `${d.screen} ${d.name}: ${r}`).toBe(true);
    }
  });

  it("names a known reason for each door that waits", () => {
    for (const d of STAFF_DOORS) if ("waits" in d) for (const w of d.waits) expect(STAFF_WAIT_REASONS, d.name).toContain(w);
  });

  it("gives every staff role a screen (the teachers' are E1–E16, T15)", () => {
    const seen = new Set(Object.values(STAFF_SCREENS).flatMap((x) => x!.roles));
    expect([...seen].sort()).toEqual(["assistant", "finance", "head", "instructor", "office", "owner", "teacher"]);
  });
});
