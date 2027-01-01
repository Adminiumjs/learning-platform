import { describe, expect, it } from "vitest";

import { finishOf, finishWord, lacksLength, minutesOf } from "./finish.ts";

describe("how a lesson is finished", () => {
  it("its check first, then its film, else the student's own tick", () => {
    expect(finishOf({ kind: "text", minutes: 12 })).toBe("tick");
    expect(finishOf({ kind: "live", minutes: 90 })).toBe("tick");
    expect(finishOf({ kind: "video", minutes: 12 })).toBe("watch");
    expect(finishOf({ kind: "quiz", needs_check: true })).toBe("check");
    expect(finishOf({ kind: "video", minutes: 12, needs_check: true })).toBe("check");
  });
  it("a film with no length is never finished by a click; one of less than a minute is", () => {
    expect([finishOf({ kind: "video", minutes: null }), lacksLength({ kind: "video", minutes: null })]).toEqual(["watch", true]);
    expect([finishOf({ kind: "video", minutes: 0 }), lacksLength({ kind: "video", minutes: 0 })]).toEqual(["tick", false]);
    expect([45, 60, 119, 120].map(minutesOf)).toEqual([0, 1, 1, 2]);
  });
  it("Adminium's figure says the same; one that never came is a film's", () => {
    expect([0, 1, 2, "2", null, undefined].map(finishWord)).toEqual(["tick", "watch", "check", "check", "watch", "watch"]);
  });
});
