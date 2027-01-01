/**
 * S13 on a live install: a quiz through Adminium's quiz door (LA4) on the assignment the learner holds, its questions
 * Forms' quiz form (CR-FORMS, Forms 1.0.48). Adminium draws each go, keeps its clock and its key, scores the hand-in
 * and shows the answers by the quiz's reveal rule: the page sends answers and reads what it is told, nothing more.
 *
 * A go is named on the page as `<assignment>:<n>`; its questions are the copy the go was drawn, in order.
 */
import type { PublicClient } from "@adminiumjs/public-client";

import { refFor, type RawDoors } from "./doors.ts";
import type { AttemptRefused, AttemptStart, AttemptSummary, LearnerPort, QuizAnswer, QuizQuestion, QuizView } from "./port.ts";
import { WaitingDoor } from "./port.ts";

type Row = Record<string, unknown>;
interface Go {
  n: number;
  state: string;
  startedAt: string | null;
  endsAt: string | null;
  handedInAt: string | null;
}
interface FormQuestion {
  id: string;
  kind: "one" | "several" | "short" | "number" | "long";
  label: unknown;
  choices?: { id: string; label: unknown }[];
}

const REFUSALS: Record<string, AttemptRefused["refused"]> = { "not-open": "not_open", closed: "closed", "no-tries": "no_attempts", "sign-in-again": "session_ends" };
const KIND: Record<FormQuestion["kind"], QuizQuestion["kind"]> = { one: "single", several: "multiple", short: "short", number: "short", long: "essay" };

/** Words Forms keeps in one language or by language: the page's, else the first. */
const wordsOf = (words: unknown, lang: string): string => {
  if (typeof words === "string") return words;
  if (words !== null && typeof words === "object") {
    const by = words as Record<string, string>;
    return by[lang] ?? Object.values(by)[0] ?? "";
  }
  return "";
};

const STATES = new Set(["open", "handed_in", "scored", "graded", "void"]);
const summaryOf = (assignmentId: string, go: Go, score: { score: number | null; scoreOf: number | null; waiting: boolean } | null = null): AttemptSummary => ({
  id: `${assignmentId}:${String(go.n)}`,
  n: go.n,
  state: (STATES.has(go.state) ? go.state : "open") as AttemptSummary["state"],
  score: score?.score ?? null,
  scoreOf: score?.scoreOf ?? null,
  essayWaiting: score?.waiting ?? false,
  handedInAt: go.handedInAt,
  endsAt: go.endsAt,
  late: false,
});

export type LiveQuiz = Pick<LearnerPort, "quiz" | "startAttempt" | "saveAnswer" | "handInAttempt">;

export function liveQuiz(client: PublicClient, raw: RawDoors | null, lang: () => string = () => "en-US"): LiveQuiz {
  const need = (): RawDoors => {
    if (raw === null) throw new WaitingDoor(["CR-FORMS"]);
    return raw;
  };
  const doorOf = async (assignmentId: string) => {
    const refs = (await client.config()).refs;
    const ref = refFor(refs, "assignments", "read") ?? "assignments";
    return `/public/records/${ref}/${encodeURIComponent(assignmentId)}/quiz`;
  };
  // Each go's copy as drawn, and the answers given so far, by `<assignment>:<n>`.
  const copies = new Map<string, { questions: FormQuestion[]; answers: Record<string, unknown> }>();
  const split = (attemptId: string) => {
    const at = attemptId.lastIndexOf(":");
    return { assignmentId: attemptId.slice(0, at), n: Number(attemptId.slice(at + 1)) };
  };
  const questionsOf = (copy: FormQuestion[]): QuizQuestion[] =>
    copy.map((q, i) => ({
      n: i + 1,
      kind: KIND[q.kind] ?? "short",
      points: 1,
      text: wordsOf(q.label, lang()),
      ...(q.choices === undefined ? {} : { options: q.choices.map((c) => wordsOf(c.label, lang())) }),
    }));
  // The page's answer (an option's index, the indexes, or text) as the form keeps it (a choice's id, the ids, text).
  const formAnswer = (q: FormQuestion, value: QuizAnswer): unknown => {
    if (q.kind === "one" && typeof value === "number") return q.choices?.[value]?.id ?? null;
    if (q.kind === "several" && Array.isArray(value)) return value.map((i) => q.choices?.[i]?.id).filter((id) => id !== undefined);
    if (q.kind === "number") return typeof value === "string" ? Number(value) : value;
    return value;
  };
  const pageAnswer = (q: FormQuestion, value: unknown): QuizAnswer | undefined => {
    if (q.kind === "one") return q.choices?.findIndex((c) => c.id === value) ?? undefined;
    if (q.kind === "several" && Array.isArray(value)) return value.map((id) => q.choices?.findIndex((c) => c.id === id) ?? -1).filter((i) => i >= 0);
    return value === null || value === undefined ? undefined : String(value);
  };
  const open = async (assignmentId: string, n: number): Promise<AttemptStart> => {
    const go = (await need().send<{ data: { attempt: Go; questions: FormQuestion[]; answers: Record<string, unknown> } }>("GET", `${await doorOf(assignmentId)}/attempts/${String(n)}`)).data;
    copies.set(`${assignmentId}:${String(n)}`, { questions: go.questions, answers: { ...go.answers } });
    const answers: Record<number, QuizAnswer> = {};
    go.questions.forEach((q, i) => {
      const given = pageAnswer(q, go.answers[q.id]);
      if (given !== undefined) answers[i + 1] = given;
    });
    return { attempt: summaryOf(assignmentId, go.attempt), questions: questionsOf(go.questions), answers };
  };
  /**
   * The quiz of a lesson: a passed go finishes the lesson on the student's progress there, so that row is made when they
   * start (Adminium matches the two). Somebody who has it already keeps it, and a start is never held up by it.
   */
  const ofLesson = async (assignmentId: string): Promise<void> => {
    try {
      const host = await client.get<Row>(refFor((await client.config()).refs, "assignments", "read") ?? "assignments", assignmentId);
      if (host["lesson_id"] === null || host["lesson_id"] === undefined) return;
      const mine = await client.list<Row>("progress", { limit: 200 });
      if (!mine.data.some((p) => String(p["lesson_id"]) === String(host["lesson_id"]))) await client.create("progress", { lesson_id: host["lesson_id"], seen_at: new Date().toISOString() });
    } catch {
      // The lesson's own page makes it too.
    }
  };
  return {
    quiz: async (assignmentId): Promise<QuizView> => {
      const r = need();
      const [state, host] = await Promise.all([r.send<{ data: { attempts: number; minutes: number | null; opensAt: string | null; closesAt: string | null; reveal: string; goes: Go[] } }>("GET", await doorOf(assignmentId)), client.get<Row>(refFor((await client.config()).refs, "assignments", "read") ?? "assignments", assignmentId)]);
      const d = state.data;
      const draw = typeof host["pool_draw"] === "number" ? host["pool_draw"] : null;
      return {
        id: assignmentId,
        courseId: String(host["course_id"] ?? ""),
        title: String(host["title"] ?? ""),
        minutes: d.minutes,
        baseMinutes: typeof host["minutes"] === "number" ? host["minutes"] : d.minutes,
        extraTime: null,
        attempts: d.attempts,
        taken: d.goes.map((go) => summaryOf(assignmentId, go)),
        opensAt: d.opensAt,
        closesAt: d.closesAt,
        reveal: d.reveal === "after_hand_in" || d.reveal === "never" ? d.reveal : "after_close",
        teacherMarked: null,
        pool: draw === null ? null : { draw, of: draw },
      };
    },
    startAttempt: async (assignmentId): Promise<AttemptStart | AttemptRefused> => {
      const r = need();
      const started = await r.send<{ data: { attempt: Go } }>("POST", `${await doorOf(assignmentId)}/attempts`).catch((e: unknown) => {
        const details = (e as { details?: { reason?: string; params?: { reason?: string } } }).details;
        const reason = details?.reason ?? details?.params?.reason;
        const refused = reason === undefined ? undefined : REFUSALS[reason];
        if (refused !== undefined) return { refused };
        throw e;
      });
      if ("refused" in started) return { refused: started.refused };
      await ofLesson(assignmentId);
      return open(assignmentId, started.data.attempt.n);
    },
    saveAnswer: async (attemptId, n, value) => {
      const { assignmentId, n: go } = split(attemptId);
      const copy = copies.get(attemptId) ?? (await open(assignmentId, go), copies.get(attemptId)!);
      const q = copy.questions[n - 1];
      if (q === undefined) return;
      copy.answers[q.id] = formAnswer(q, value);
      await need().send("PUT", `${await doorOf(assignmentId)}/attempts/${String(go)}/answers`, { answers: copy.answers });
    },
    handInAttempt: async (attemptId) => {
      const { assignmentId, n } = split(attemptId);
      const door = await doorOf(assignmentId);
      const copy = copies.get(attemptId);
      await need().send("POST", `${door}/attempts/${String(n)}/hand-in`, copy === undefined ? {} : { answers: copy.answers });
      const result = (await need().send<{ data: { attempt: Go; score: number | null; scoreOf: number | null; waiting: boolean } }>("GET", `${door}/attempts/${String(n)}/result`)).data;
      return summaryOf(assignmentId, result.attempt, result);
    },
  };
}
