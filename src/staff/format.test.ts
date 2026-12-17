import { describe, expect, it } from "vitest";

import { instantOfWall, wallIn } from "./format.ts";

describe("wall clocks in the school's zone", () => {
  it("Lisbon in summer and winter time, and back", () => {
    expect(instantOfWall("2026-10-14T23:59", "Europe/Lisbon")).toBe("2026-10-14T22:59:00.000Z");
    expect(instantOfWall("2026-12-01T09:00", "Europe/Lisbon")).toBe("2026-12-01T09:00:00.000Z");
    expect(wallIn("2026-10-14T22:59:00.000Z", "Europe/Lisbon")).toBe("2026-10-14T23:59");
    expect(instantOfWall("2026-10-14T23:59", "Asia/Tokyo")).toBe("2026-10-14T14:59:00.000Z");
    expect(instantOfWall("14/10/2026", "Europe/Lisbon")).toBeNull();
  });
});
