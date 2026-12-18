/**
 * The demo's key for Tessera's "Unit 4 check" (P7 A3), and the answers the demo hands in for Aylin. A key never
 * ships in a sample file (CF22): this one lives only in the demo build, so the card can score a hand-in the way the
 * server would. The answers miss one opening in question 3, so the scored part comes to 14 of 18, with the essay
 * waiting for Daniel (the comp's figures, worked out, not typed).
 *
 * DEMO ONLY.
 */
import type { QuizAnswer } from "../data/port.ts";
import { scoreQuiz, type QuizAnswerValue, type QuizKeyEntry } from "./score.ts";

/** By question number; choice ids are the options' positions. */
export const UNIT4_KEY: Record<string, QuizKeyEntry> = {
  "1": { kind: "one", points: 2, right: "1" },
  "2": { kind: "one", points: 2, right: "1" },
  "3": { kind: "several", points: 4, right: ["0", "2"], partial: false },
  "4": { kind: "short", points: 2, accepted: ["apologies", "apology"], caseSensitive: false },
  "5": { kind: "short", points: 2, accepted: ["sent"], caseSensitive: false },
  "6": { kind: "one", points: 2, right: "0" },
  "7": { kind: "several", points: 4, right: ["0", "2"], partial: false },
  "8": { kind: "long", points: 10 },
};

/** Aylin's answers, as the quiz screen saves them (a choice by its position). */
export const AYLIN_UNIT4: Record<number, QuizAnswer> = {
  1: 1,
  2: 1,
  3: [0],
  4: "apologies",
  5: "sent",
  6: 0,
  7: [0, 2],
  8: "Dear Sir or Madam, I am writing to complain about my order, which arrived two weeks late. I needed the books for a course, so I had to buy them again in a shop. I would like a refund of the delivery cost, or a voucher for my next order. I look forward to hearing from you. Yours sincerely, Aylin Demir",
};

const asKeyAnswer = (a: QuizAnswer): QuizAnswerValue => (Array.isArray(a) ? a.map(String) : typeof a === "number" ? String(a) : a);

/** The demo's scorer for the sample source: the Unit 4 check by its key; any other quiz waits, as without a key. */
export function demoScorer(title: string, answers: Readonly<Record<number, QuizAnswer>>) {
  if (title !== "Unit 4 check") return null;
  const byId = Object.fromEntries(Object.entries(answers).map(([n, a]) => [n, asKeyAnswer(a)]));
  const s = scoreQuiz(UNIT4_KEY, byId);
  return { score: s.score, scoreOf: s.scoreOf, waiting: s.waiting.length > 0 };
}
