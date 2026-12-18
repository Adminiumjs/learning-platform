/**
 * The demo card's world (P7): every move changes the sample's world by the rule the server uses, never a scripted
 * screen. The quiz is scored by the quiz door's rule (`score.ts`, held to its documented cases), the clock moves the
 * data, and each persona is the person the card names.
 */
import { describe, expect, it } from "vitest";

import { SAMPLE_MOMENT } from "../data/sample.ts";
import { AYLIN_UNIT4, demoScorer, UNIT4_KEY } from "./key.ts";
import { scoreAnswer, scoreQuiz } from "./score.ts";
import { DEMO_CARD } from "./card.ts";
import { demoPort, START, tonightsClass, unit4, WEEK } from "./world.ts";

describe("the quiz door's rule, as the demo copies it", () => {
  it("scores each kind as the contract says", () => {
    expect(scoreAnswer({ kind: "one", points: 2, right: "1" }, "1")).toBe(2);
    expect(scoreAnswer({ kind: "several", points: 4, right: ["0", "2"], partial: false }, ["0"])).toBe(0);
    expect(scoreAnswer({ kind: "several", points: 4, right: ["0", "2"], partial: true }, ["0", "3"])).toBe(0);
    expect(scoreAnswer({ kind: "several", points: 4, right: ["0", "2"], partial: true }, ["0"])).toBe(2);
    expect(scoreAnswer({ kind: "short", points: 2, accepted: ["Apologies"], caseSensitive: false }, "  apologies ")).toBe(2);
    expect(scoreAnswer({ kind: "short", points: 2, accepted: ["Apologies"], caseSensitive: true }, "apologies")).toBe(0);
    expect(scoreAnswer({ kind: "number", points: 1, value: 3, tolerance: 0.5 }, 3.4)).toBe(1);
    expect(scoreAnswer({ kind: "long", points: 10 }, "words")).toBeNull();
    expect(scoreAnswer({ kind: "one", points: 2, right: "1" }, undefined)).toBe(0);
  });
  it("Aylin's Unit 4 check: 14 of 18 on the scored part, the essay waiting (P7 A3)", () => {
    expect(scoreQuiz(UNIT4_KEY, { "1": "1" })).toMatchObject({ scoreOf: 18, waiting: ["8"] });
    expect(demoScorer("Unit 4 check", AYLIN_UNIT4)).toEqual({ score: 14, scoreOf: 18, waiting: true });
    expect(demoScorer("Another quiz", AYLIN_UNIT4)).toBeNull();
  });
});

describe("the world", () => {
  it("opens on Aylin, an academy's student, on the sample's morning", async () => {
    const port = demoPort(START);
    expect(port.now()).toBe(SAMPLE_MOMENT);
    expect((await port.me())?.name).toBe("Aylin Demir");
  });
  it("moves the clock a week: the same rows, read a week on", async () => {
    const port = demoPort({ ...START, shift: WEEK });
    expect(new Date(port.now()).toISOString()).toBe("2026-10-20T08:20:00.000Z");
  });
  it("hands in the Unit 4 quiz through the screen's own port, scored by the rule", async () => {
    const port = demoPort(START);
    const started = await port.startAttempt(unit4());
    if (!("attempt" in started)) throw new Error(`refused: ${started.refused}`);
    for (const [n, value] of Object.entries(AYLIN_UNIT4)) await port.saveAnswer(started.attempt.id, Number(n), value);
    expect(await port.handInAttempt(started.attempt.id)).toMatchObject({ state: "scored", score: 14, scoreOf: 18, essayWaiting: true });
  });
  it("tonight's live class is B1 Evenings at 19:00, the clock five minutes in", () => {
    const t = tonightsClass();
    expect(new Date(SAMPLE_MOMENT + t.shift).toISOString()).toBe("2026-10-13T18:05:00.000Z");
  });
  it("the guardian is Carla, who follows Leo", async () => {
    const port = demoPort({ ...START, persona: "guardian", shape: "school" });
    expect((await port.me())?.name).toBe("Carla Santos");
    expect((await port.wards()).map((w) => w.name)).toContain("Leo Santos");
  });
  it("each shape signs in its own learner", async () => {
    expect((await demoPort({ ...START, shape: "creator" }).me())?.name).toBe("Hugo Martins");
    expect((await demoPort({ ...START, shape: "school" }).me())?.name).toBe("Leo Santos");
  });
});

describe("the card", () => {
  it("offers the four moves, the shape switch and a reset by the app's own words", () => {
    expect(DEMO_CARD.screens.map((s) => s.id)).toEqual(["today", "live", "quiz", "students"]);
    expect(DEMO_CARD.screens.find((s) => s.id === "quiz")?.shortcuts?.map((s) => s.id)).toEqual(["hand-in"]);
    expect(DEMO_CARD.modes[0]?.options.map((o) => o.id)).toEqual(["creator", "academy", "school"]);
    expect(DEMO_CARD.clock.advance.map((a) => a.id)).toEqual(["week"]);
  });
});
