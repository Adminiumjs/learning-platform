/**
 * How a student finishes a lesson, as Adminium works it out (`lessons.finish`, `tables/teaching.ts`): by passing its
 * check, by watching its film, or by their own "Mark done". The pages say which, and the sample works it out the same.
 */
import type { Row } from "../staff/port.ts";

export type Finish = "tick" | "watch" | "check";
const WORDS: readonly Finish[] = ["tick", "watch", "check"];

/** Adminium's figure as a word; one it never sent is a film's, the strictest a page can show without a check. */
export const finishWord = (figure: unknown): Finish => (figure === null || figure === undefined || figure === "" ? "watch" : (WORDS[Number(figure)] ?? "check"));

/** The same from the lesson's own columns. A film of less than a minute (length 0) is a tick, as a text is. */
export function finishOf(lesson: Row): Finish {
  if (lesson["needs_check"] === true) return "check";
  return lesson["kind"] === "video" && lesson["minutes"] !== 0 ? "watch" : "tick";
}

/** A film nobody has said the length of: it can't be finished until somebody does. */
export const lacksLength = (lesson: Row): boolean => finishOf(lesson) === "watch" && (lesson["minutes"] === null || lesson["minutes"] === undefined);

/** A film's length as the lesson keeps it: whole minutes, 0 for one shorter than a minute. */
export const minutesOf = (seconds: number): number => Math.floor(Math.max(0, seconds) / 60);
