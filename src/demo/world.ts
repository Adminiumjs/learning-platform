/**
 * The demo card's world (P7, plan §8): Tessera's sample on a clock that stands on Tuesday 13 October 2026, 09:20 in
 * Lisbon until the card moves it, with the sample's rules doing the work. Moving the clock a week moves the data: the
 * class's Unit 5 release has opened, Today counts week 6 of 14, the quiz window has closed. Handing in the Unit 4
 * quiz scores it by the server's rule (`score.ts`) on the demo's own key. Nothing is sent or charged: there is no
 * server, and every address is on `example.com`.
 *
 * Who the card shows: a learner of the chosen shape (Hugo, a creator's student; Aylin in B1 Evenings, an academy's;
 * Leo in Teen B1, a school's), or Carla, Leo's guardian.
 *
 * DEMO ONLY: no surface bundle imports it.
 */
import { SAMPLE_MOMENT } from "../data/sample.ts";
import { sampleRows, sampleSource } from "../data/sampleSource.ts";
import type { LearnerPort, ModuleId } from "../data/port.ts";
import { demoScorer } from "./key.ts";

export const SHAPES = ["creator", "academy", "school"] as const;
export type Shape = (typeof SHAPES)[number];
export type Persona = "learner" | "guardian";

export const LEARNER: Record<Shape, string> = { creator: "hugo.martins@example.com", academy: "aylin.demir@example.com", school: "leo.santos@example.com" };
export const GUARDIAN = "carla.santos@example.com";
const MODULES: Record<Shape, ModuleId[]> = { creator: ["creator"], academy: ["creator", "academy"], school: ["creator", "academy", "school"] };

export const HOUR = 3_600_000;
export const WEEK = 7 * 24 * HOUR;

export interface DemoState {
  /** How far the card moved the clock from the sample's morning. */
  shift: number;
  persona: Persona;
  shape: Shape;
}

export const START: DemoState = { shift: 0, persona: "learner", shape: "academy" };

/** The world's port for a state: who is signed in, which kinds of school are on, and the moved clock. */
export function demoPort(state: DemoState): LearnerPort {
  return sampleSource({
    as: state.persona === "guardian" ? GUARDIAN : LEARNER[state.shape],
    modules: MODULES[state.shape],
    clock: () => SAMPLE_MOMENT + state.shift,
    scorer: demoScorer,
  });
}

type Row = Record<string, unknown>;
const rows = (ref: string): Row[] => (sampleRows()[ref] ?? []) as Row[];

/** Tonight's B1 Evenings session (P7 A4): its id, and the clock five minutes after it starts. */
export function tonightsClass(): { sessionId: string; shift: number } {
  const b1 = rows("classes").find((c) => c["name"] === "B1 Evenings");
  const day = new Date(SAMPLE_MOMENT).toISOString().slice(0, 10);
  const s = rows("sessions").find((x) => x["class_id"] === b1?.["id"] && String(x["starts_at"]).startsWith(day));
  if (s === undefined) throw new Error("the sample has no B1 Evenings session on its morning's day");
  return { sessionId: String(s["id"]), shift: new Date(String(s["starts_at"])).getTime() + 5 * 60_000 - SAMPLE_MOMENT };
}

/** The Unit 4 check's assignment (P7 A3). */
export function unit4(): string {
  const a = rows("assignments").find((x) => x["title"] === "Unit 4 check");
  if (a === undefined) throw new Error("the sample has no Unit 4 check");
  return String(a["id"]);
}
