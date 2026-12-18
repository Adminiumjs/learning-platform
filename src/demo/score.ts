/**
 * The quiz door's scoring rule, as the server runs it (`@adminiumjs/add-on-contracts/forms`, `scoreAnswer` and
 * `scoreQuiz`, 0.4.0-rc.17), for the demo card's "Hand in the Unit 4 quiz" (P7 A3, plan §8: scored by the rule the
 * server uses). A copy, kept line for line: the contracts package wants Vitest 3 beside it and this app runs 2, so it
 * cannot be installed here yet. `score.test.ts` holds the copy to the rule's documented cases; when the app moves to
 * Vitest 3 this file becomes the import.
 *
 * DEMO ONLY: no surface bundle imports it.
 */
export type QuizKeyEntry =
  | { kind: "one"; points: number; right: string }
  | { kind: "several"; points: number; right: string[]; partial: boolean }
  | { kind: "short"; points: number; accepted: string[]; caseSensitive: boolean }
  | { kind: "number"; points: number; value: number; tolerance: number }
  | { kind: "long"; points: number };
export type QuizAnswerValue = string | string[] | number;

const cents = (value: number): number => Math.round(value * 100) / 100;
const fold = (words: string, caseSensitive: boolean): string => {
  const folded = words.normalize("NFKC").trim().replace(/\s+/g, " ");
  return caseSensitive ? folded : folded.toLocaleLowerCase("und");
};

/** What one answer earns on its key entry; null for a question a person grades. */
export function scoreAnswer(entry: QuizKeyEntry, answer: QuizAnswerValue | null | undefined): number | null {
  if (entry.kind === "long") return null;
  if (answer === null || answer === undefined) return 0;
  switch (entry.kind) {
    case "one":
      return answer === entry.right ? entry.points : 0;
    case "several": {
      if (!Array.isArray(answer)) return 0;
      const right = new Set(entry.right);
      const picks = new Set(answer);
      const hits = [...picks].filter((pick) => right.has(pick)).length;
      const misses = picks.size - hits;
      if (!entry.partial) return hits === right.size && misses === 0 ? entry.points : 0;
      return cents(Math.max(0, ((hits - misses) / right.size) * entry.points));
    }
    case "short":
      if (typeof answer !== "string") return 0;
      return entry.accepted.some((words) => fold(words, entry.caseSensitive) === fold(answer, entry.caseSensitive)) ? entry.points : 0;
    case "number":
      return typeof answer === "number" && Math.abs(answer - entry.value) <= entry.tolerance + 1e-9 ? entry.points : 0;
  }
}

/** A hand-in's score on its key: the points so far, what the scored part is worth, and whether a person grades more. */
export function scoreQuiz(key: Readonly<Record<string, QuizKeyEntry>>, answers: Readonly<Record<string, QuizAnswerValue>>): { score: number; scoreOf: number; waiting: string[] } {
  let score = 0;
  let scoreOf = 0;
  const waiting: string[] = [];
  for (const [id, entry] of Object.entries(key)) {
    const got = scoreAnswer(entry, answers[id]);
    if (got === null) waiting.push(id);
    else {
      score += got;
      scoreOf += entry.points;
    }
  }
  return { score: cents(score), scoreOf: cents(scoreOf), waiting };
}
