import { describe, expect, it } from "vitest";

import { daysLeft, recordingProblem, removeOnFor, withoutNotice } from "./recordings.ts";

const ended = { recorded: true, endsAt: "2026-10-13T19:30:00.000Z" };
const now = "2026-10-13T20:00:00.000Z";

describe("adding a recording", () => {
  it("only to a session marked recorded, once it ended, an https link, once", () => {
    expect(recordingProblem({ session: ended, link: "https://meet.example.com/rec/9", now, has: false })).toBeNull();
    expect(recordingProblem({ session: { ...ended, recorded: false }, link: "https://meet.example.com/rec/9", now, has: false })).toBe("not_recorded");
    expect(recordingProblem({ session: ended, link: "https://meet.example.com/rec/9", now: "2026-10-13T19:00:00.000Z", has: false })).toBe("not_ended");
    expect(recordingProblem({ session: ended, link: "https://meet.example.com/rec/9", now, has: true })).toBe("already");
    for (const link of ["http://meet.example.com/rec", "javascript:alert(1)", "meet.example.com", "https://user:pw@meet.example.com/x", "https://localhost/x"]) expect(recordingProblem({ session: ended, link, now, has: false })).toBe("bad_link");
  });
});

describe("kept, then removed", () => {
  it("the school's days after the class's day on its calendar", () => {
    expect(removeOnFor("2026-10-13T19:30:00.000Z", 90, "Europe/Lisbon")).toBe("2027-01-11");
    // 23:30 UTC on the 13th is already the 14th in Tokyo.
    expect(removeOnFor("2026-10-13T23:30:00.000Z", 1, "Asia/Tokyo")).toBe("2026-10-15");
    expect(removeOnFor("2026-10-13T19:30:00.000Z", null, "Europe/Lisbon")).toBe("2027-01-11");
    expect(daysLeft("2027-01-11", "2026-10-13")).toBe(90);
    expect(daysLeft("2026-10-13", "2026-10-13")).toBe(0);
  });
  it("present without the notice on record is counted", () => {
    expect(withoutNotice([{ mark: "present", noticeAt: "2026-10-13T17:58:00.000Z" }, { mark: "late", noticeAt: null }, { mark: "absent", noticeAt: null }, { mark: "late", noticeAt: "2026-10-13T18:20:00.000Z" }])).toBe(1);
  });
});
