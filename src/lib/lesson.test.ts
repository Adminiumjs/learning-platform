import { describe, expect, it } from "vitest";

import { isVtt, kindLocked, kindOf, lessonKindColumn, newAssignment, onVideoService, placeOf, videoLink } from "./lesson.ts";

describe("E4's video links (LA3)", () => {
  it("takes YouTube and Vimeo films as their players' own embed addresses", () => {
    expect(videoLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toEqual({ player: "youtube", embed: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" });
    expect(videoLink("https://youtu.be/dQw4w9WgXcQ")).toMatchObject({ embed: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" });
    expect(videoLink("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ")).toMatchObject({ player: "youtube" });
    expect(videoLink("https://vimeo.com/76979871")).toEqual({ player: "vimeo", embed: "https://player.vimeo.com/video/76979871" });
    expect(videoLink("https://vimeo.com/76979871/abc123def0")).toMatchObject({ embed: "https://player.vimeo.com/video/76979871?h=abc123def0" });
  });
  it("refuses every other link, a plain http one, one with a user, and a broken id", () => {
    for (const bad of ["https://example.com/film.mp4", "http://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://u:p@youtube.com/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/watch?v=short", "https://vimeo.com/channels/staff", "javascript:alert(1)", "not a link"]) expect(videoLink(bad), bad).toBeNull();
  });
});

describe("what a lesson is", () => {
  const lesson = { id: 86, course_id: 7, title: "Making polite requests", module_id: 25, position: 10 };
  it("reads its assignment, and writes its own kind column", () => {
    expect(kindOf(lesson, null)).toBe("plain");
    expect(kindOf(lesson, { kind: "peer" })).toBe("peer");
    expect(lessonKindColumn("plain", [{ kind: "video_link" }])).toBe("video");
    expect(lessonKindColumn("plain", [])).toBe("text");
    expect(lessonKindColumn("peer", [])).toBe("assignment");
    expect(lessonKindColumn("quiz", [])).toBe("quiz");
    expect(newAssignment(lesson, "quiz")).toMatchObject({ course_id: 7, lesson_id: 86, kind: "quiz", title: "Making polite requests", attempts: 1, reveal: "after_close" });
  });
  it("locks once work is handed in or a quiz started; a draft doesn't count", () => {
    const a = { id: 3, locked: false };
    expect(kindLocked(a, [{ assignment_id: 3, state: "draft" }], [])).toBe(false);
    expect(kindLocked(a, [{ assignment_id: 3, state: "handed_in" }], [])).toBe(true);
    expect(kindLocked(a, [], [{ assignment_id: 3 }])).toBe(true);
    expect(kindLocked({ id: 4, locked: true }, [], [])).toBe(true);
  });
  it("knows a film on the video service from a file", () => {
    expect(["vid_abc", "fil_abc", "sample:vid_abc.mp4", null].map(onVideoService)).toEqual([true, false, false, false]);
  });
  it("names its place, and knows a WebVTT file", () => {
    expect(placeOf(lesson, { title: "Unit 4 · Polite requests" }, [{ id: 85, module_id: 25, position: 9 }, lesson])).toEqual({ module: "Unit 4", n: 2 });
    expect([isVtt("WEBVTT\n\n00:00"), isVtt("﻿WEBVTT - x"), isVtt("1\n00:00:01,000"), isVtt("WEBVTTX")]).toEqual([true, true, false, false]);
  });
});
