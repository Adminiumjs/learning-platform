/**
 * S13 Quiz (P1 S13, S13s): the rules before starting, one question at a time
 * with a numbered nav, the end time from the school's server, and the result.
 * Refusals (not open, the session ends first) and a late hand-in are notes.
 *
 * Every part is the quiz door's (LA4, on Forms' quiz forms): the attempt's clock, the questions drawn, the
 * answers saved as the learner goes, the score. Nothing is scored here.
 */
import { useState } from "react";

import { Btn, Check, Chip, Field, Icon, Mono, Note, Radio } from "../../../components/ui.tsx";
import type { AttemptStart, AttemptSummary, QuizAnswer, QuizView, School } from "../../../data/port.ts";
import { dayOf, dayTimeOf, timeOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";

export type QuizRefusal = "not_open" | "closed" | "no_attempts" | "session_ends";

export interface QuizRulesProps {
  school: School;
  quiz: QuizView;
  now: string;
  refused: { reason: QuizRefusal; opensAt?: string } | null;
  starting: boolean;
  onStart: () => void;
  onSignIn: () => void;
}

/** The rules card (S13s Rules, Extra time), or the refusal in its place. */
export function QuizRules({ school, quiz, now, refused, starting, onStart, onSignIn }: QuizRulesProps) {
  const { t, locale } = useI18n();
  const open = quiz.taken.find((a) => a.state === "open");
  const left = quiz.attempts - quiz.taken.length;
  const last = [...quiz.taken].reverse().find((a) => a.state !== "open");
  const notOpen = refused?.reason === "not_open" || (quiz.opensAt !== null && now < quiz.opensAt);
  if (notOpen)
    return (
      <div className="card pad quiz-card">
        <Note tone="t-n" icon="lock">
          {t("quiz.opens")} <Mono>{dayTimeOf(locale, refused?.opensAt ?? quiz.opensAt!, school.zone)}</Mono>.
        </Note>
      </div>
    );
  if (refused?.reason === "session_ends")
    return (
      <div className="card pad col quiz-card" style={{ gap: 12 }}>
        <Note tone="t-warn" icon="triangle-alert" alert>
          {t("quiz.sessionEnds")}
        </Note>
        <Btn onClick={onSignIn}>{t("quiz.signInAgain")}</Btn>
      </div>
    );
  const closed = refused?.reason === "closed" || (quiz.closesAt !== null && now > quiz.closesAt);
  return (
    <div className="col" style={{ gap: 16 }}>
      {last !== undefined ? <QuizResult school={school} quiz={quiz} attempt={last} /> : null}
      <section className="card pad col quiz-card" style={{ gap: 10 }} aria-labelledby="quiz-title">
        <h1 className="h2" id="quiz-title">
          {quiz.title}
        </h1>
        <ul className="rules">
          {quiz.minutes !== null ? (
            <li>
              <Icon name="timer" />
              {quiz.extraTime !== null && quiz.extraTime > 0 && quiz.baseMinutes !== null ? (
                <span>
                  {t("quiz.minutesShort", { n: quiz.minutes })} <span className="chip t-acc">{t("quiz.extraTime")}</span> {t("quiz.insteadOf", { n: quiz.baseMinutes })}
                </span>
              ) : (
                <span>{t("quiz.minutes", { n: quiz.minutes })}</span>
              )}
            </li>
          ) : null}
          {quiz.extraTime === null || quiz.extraTime === 0 ? (
            <>
              <li>
                <Icon name="repeat" />
                <span>
                  {quiz.attempts === 1 ? t("quiz.attempt1") : t("quiz.attempts", { n: quiz.attempts })} · {left === 1 ? t("quiz.left1") : t("quiz.left", { n: Math.max(left, 0) })}
                </span>
              </li>
              {quiz.closesAt !== null ? (
                <li>
                  <Icon name="calendar-days" />
                  <span>
                    {t("quiz.openUntil")} <Mono>{dayTimeOf(locale, quiz.closesAt, school.zone)}</Mono>
                  </span>
                </li>
              ) : null}
              <li>
                <Icon name="eye" />
                <span>
                  {quiz.reveal === "never" ? (
                    t("quiz.revealNever")
                  ) : quiz.reveal === "after_hand_in" || quiz.closesAt === null ? (
                    t("quiz.revealHandIn")
                  ) : (
                    <>
                      {t("quiz.revealAfter")} <Mono>{dayOf(locale, zonedDay(quiz.closesAt, school.zone))}</Mono>
                    </>
                  )}
                </span>
              </li>
              {(quiz.teacherMarked ?? []).map((n) => (
                <li key={n}>
                  <Icon name="pencil" />
                  <span>{t("quiz.teacherMarks", { n })}</span>
                </li>
              ))}
            </>
          ) : null}
        </ul>
        {quiz.pool !== null ? <p className="tiny">{t("quiz.pool", { draw: quiz.pool.draw, of: quiz.pool.of })}</p> : null}
        {closed ? (
          <Note tone="t-n" icon="lock">
            {t("quiz.closed")}
          </Note>
        ) : left <= 0 && open === undefined ? (
          <Note tone="t-n" icon="info">
            {t("quiz.noneLeft")}
          </Note>
        ) : (
          <Btn kind="primary" className="wide" disabled={starting} onClick={onStart}>
            {open !== undefined ? t("quiz.carryOn", { n: open.n }) : quiz.taken.length === 0 && quiz.attempts === 1 ? t("quiz.start") : t("quiz.startN", { n: quiz.taken.length + 1 })}
          </Btn>
        )}
      </section>
    </div>
  );
}

/** S13s Result and Late: the score of the scored part, an essay waiting, when answers show. */
export function QuizResult({ school, quiz, attempt }: { school: School; quiz: QuizView; attempt: AttemptSummary }) {
  const { t, locale } = useI18n();
  return (
    <section className="card pad col quiz-card" style={{ gap: 10 }} aria-labelledby={`quiz-result-${attempt.id}`}>
      <h2 className="h2" id={`quiz-result-${attempt.id}`}>
        {t("quiz.handedIn")}
      </h2>
      {attempt.score !== null && attempt.scoreOf !== null ? (
        <p className="score">
          <Mono>
            {String(attempt.score)} / {String(attempt.scoreOf)}
          </Mono>{" "}
          {attempt.essayWaiting ? t("quiz.scoredPart") : t("quiz.points")}
        </p>
      ) : (
        <Note tone="t-info" icon="hourglass">
          {t("quiz.scoring")}
        </Note>
      )}
      {attempt.late && attempt.endsAt !== null ? (
        <Note tone="t-warn" icon="clock">
          {t("quiz.late")} <Mono>{timeOf(locale, attempt.endsAt, school.zone)}</Mono> {t("quiz.lateKept")}
        </Note>
      ) : null}
      {attempt.essayWaiting && attempt.score !== null ? (
        <Note tone="t-info" icon="hourglass">
          {t("quiz.essayWaiting")}
        </Note>
      ) : null}
      {quiz.reveal === "after_close" && quiz.closesAt !== null ? (
        <p className="tiny">
          {t("quiz.answersAfter")} <Mono>{dayTimeOf(locale, quiz.closesAt, school.zone)}</Mono>.
        </p>
      ) : quiz.reveal === "never" ? (
        <p className="tiny">{t("quiz.revealNever")}</p>
      ) : null}
    </section>
  );
}

export interface QuizTakeProps {
  school: School;
  quiz: QuizView;
  start: AttemptStart;
  /** The question shown first (the gallery opens on question 3). */
  first?: number;
  saving: boolean;
  onAnswer: (n: number, value: QuizAnswer) => void;
  onHandIn: () => void;
}

const answered = (v: QuizAnswer | undefined): boolean => (v === undefined ? false : Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.trim() !== "" : true);

/** S13: one question at a time; answers are sent as the learner goes. */
export function QuizTake({ school, quiz, start, first = 0, saving, onAnswer, onHandIn }: QuizTakeProps) {
  const { t, locale } = useI18n();
  const [at, setAt] = useState(first);
  const [answers, setAnswers] = useState<Record<number, QuizAnswer>>(start.answers);
  const [confirm, setConfirm] = useState(false);
  const qs = start.questions;
  const q = qs[at];
  const set = (n: number, value: QuizAnswer) => {
    setAnswers({ ...answers, [n]: value });
    onAnswer(n, value);
  };
  const unanswered = qs.filter((x) => !answered(answers[x.n])).length;
  return (
    <section className="col quiz-take" style={{ gap: 16 }} aria-labelledby="quiz-head">
      <div className="row">
        <h1 className="h3 grow" id="quiz-head">
          {t("quiz.attemptOf", {
            title: quiz.title,
            n: start.attempt.n,
            of: quiz.attempts,
          })}
        </h1>
        {start.attempt.endsAt !== null ? (
          <Chip tone="t-warn" icon="timer">
            {t("quiz.endsAt")} <Mono>{timeOf(locale, start.attempt.endsAt, school.zone)}</Mono>
          </Chip>
        ) : null}
      </div>
      <nav aria-label={t("quiz.questions")}>
        <ol className="qnav">
          {qs.map((x, i) => (
            <li key={x.n}>
              <button
                type="button"
                className={`btn btn-sm qn${i === at ? " on" : answered(answers[x.n]) ? " done" : ""}`}
                aria-current={i === at ? "step" : undefined}
                aria-label={answered(answers[x.n]) ? t("quiz.qAnswered", { n: x.n }) : t("quiz.q", { n: x.n })}
                onClick={() => setAt(i)}
              >
                <Mono>{String(x.n)}</Mono>
              </button>
            </li>
          ))}
        </ol>
      </nav>
      {q !== undefined ? (
        <div className="card pad col" style={{ gap: 10 }}>
          <p className="tiny">
            {t("quiz.questionOf", { n: at + 1, of: qs.length })} · {q.points === 1 ? t("quiz.point1") : t("quiz.pointsN", { n: q.points })}
          </p>
          <fieldset className="col qset">
            <legend className="h3 qtext">{q.text}</legend>
            {q.kind === "single" ? (
              (q.options ?? []).map((o, i) => <Radio key={o} name={`q${String(q.n)}`} checked={answers[q.n] === i} onChange={() => set(q.n, i)} label={o} />)
            ) : q.kind === "multiple" ? (
              (q.options ?? []).map((o, i) => {
                const now = Array.isArray(answers[q.n]) ? (answers[q.n] as number[]) : [];
                return <Check key={o} id={`q${String(q.n)}-${String(i)}`} checked={now.includes(i)} onChange={(on) => set(q.n, on ? [...now, i].sort() : now.filter((x) => x !== i))} label={o} />;
              })
            ) : (
              <Field id={`q${String(q.n)}-a`} label={q.kind === "essay" ? t("quiz.yourText") : t("quiz.yourAnswer")} hint={q.kind === "essay" ? t("quiz.teacherMarksThis") : undefined}>
                {q.kind === "essay" ? (
                  <textarea id={`q${String(q.n)}-a`} className="in work-text" value={typeof answers[q.n] === "string" ? (answers[q.n] as string) : ""} onChange={(e) => set(q.n, e.target.value)} />
                ) : (
                  <input
                    id={`q${String(q.n)}-a`}
                    className="in"
                    value={typeof answers[q.n] === "string" ? (answers[q.n] as string) : ""}
                    onChange={(e) => set(q.n, e.target.value)}
                    autoComplete="off"
                  />
                )}
              </Field>
            )}
          </fieldset>
        </div>
      ) : null}
      {confirm ? (
        <div className="card pad-s col confirm" style={{ gap: 8 }} role="group" aria-labelledby="quiz-sure">
          <b id="quiz-sure">{unanswered === 0 ? t("quiz.sure") : unanswered === 1 ? t("quiz.sureOpen1") : t("quiz.sureOpen", { n: unanswered })}</b>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn kind="quiet" onClick={() => setConfirm(false)}>
              {t("quiz.back")}
            </Btn>
            <Btn kind="primary" icon="send" disabled={saving} onClick={onHandIn}>
              {t("quiz.handIn")}
            </Btn>
          </div>
        </div>
      ) : (
        <div className="row">
          <Btn icon="arrow-left" disabled={at === 0} onClick={() => setAt(at - 1)}>
            {t("quiz.previous")}
          </Btn>
          <span className="grow" />
          {at < qs.length - 1 ? (
            <Btn kind="primary" icon="arrow-right" onClick={() => setAt(at + 1)}>
              {t("quiz.next")}
            </Btn>
          ) : (
            <Btn kind="primary" icon="send" onClick={() => setConfirm(true)}>
              {t("quiz.handIn")}
            </Btn>
          )}
        </div>
      )}
      <p className="tiny">{t("quiz.savedAsYouGo")}</p>
    </section>
  );
}
