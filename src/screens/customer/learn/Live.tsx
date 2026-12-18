/**
 * S16 Live class (P1 S16): a 440 px panel the learner keeps beside the meeting
 * window. Before: the recorded notice, then the meeting opens. During: the
 * session code for attendance, the agenda, a quiz the teacher opened, the
 * materials and a question for the teacher. After: the recording.
 *
 * Waits on LA1 (the session's rows) and LA3 (its recording).
 */
import { useState } from "react";

import { Btn, Chip, Field, Icon, Mono, Note } from "../../../components/ui.tsx";
import type { LiveSession, School } from "../../../data/port.ts";
import { addDays, dayOf, timeOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { Fill } from "../catalogue/parts.tsx";

export type LiveStep = "before" | "during" | "after";

export const liveStep = (live: Pick<LiveSession, "endsAt">, now: string, joined: boolean): LiveStep => (now >= live.endsAt ? "after" : joined ? "during" : "before");

export interface LiveProps {
  school: School;
  live: LiveSession;
  now: string;
  step: LiveStep;
  sending: boolean;
  /** A wrong code was sent: the field says so. */
  wrongCode: boolean;
  onJoin: () => void;
  onCode: (code: string) => void;
  /** Asking the teacher during the class; absent where the door waits (`screens.ts` parts). */
  onAsk?: ((text: string) => void) | undefined;
  /** The quiz (S13, slice 5); absent until it is drawn. */
  onQuiz?: () => void;
  onBack: () => void;
}

export default function Live({ school, live, now, step, sending, wrongCode, onJoin, onCode, onAsk, onQuiz, onBack }: LiveProps) {
  const { t, locale } = useI18n();
  const [code, setCode] = useState("");
  const [ask, setAsk] = useState("");
  const span = `${timeOf(locale, live.startsAt, school.zone)}–${timeOf(locale, live.endsAt, school.zone)}`;
  const head = (
    <div className="live-head row">
      <button type="button" className="live-mark" aria-label={t("live.close", { school: school.name })} onClick={onBack}>
        <span className="mark" aria-hidden="true">
          <Icon name="layout-grid" size={15} />
        </span>
      </button>
      <b className="grow">
        {t("live.head", { n: live.n })} · <Mono>{span}</Mono>
      </b>
      {live.recorded ? (
        <Chip tone="t-warn" icon="circle-dot">
          {t("live.recordedChip")}
        </Chip>
      ) : null}
    </div>
  );
  const before = (
    <>
      <h1 className="h2">{t("live.before")}</h1>
      {live.recorded ? (
        <Note tone="t-warn" icon="circle-dot">
          <b>{t("live.isRecorded")}</b>{" "}
          {live.keepDays !== null ? <Fill text={t("live.keep")} parts={{ days: <Mono>{live.keepDays}</Mono> }} /> : t("live.keepClass")}
        </Note>
      ) : null}
      <Btn kind="primary" icon="video" onClick={onJoin} disabled={live.meetingLink === null}>
        {live.recorded ? t("live.joinRecorded") : t("live.join")}
      </Btn>
      <p className="tiny">{live.meetingLink === null ? t("live.noLink") : t("live.window")}</p>
    </>
  );
  const during = (
    <>
      <div className="row">
        <Btn small icon="video" onClick={onJoin} disabled={live.meetingLink === null}>
          {t("live.back")}
        </Btn>
        <span className="grow" />
        <span className="tiny m">{timeOf(locale, now, school.zone)}</span>
      </div>
      <form
        className="card pad-s col"
        style={{ gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim() !== "") onCode(code.trim());
        }}
      >
        <b>{t("live.attendance")}</b>
        {live.present ? (
          <Note tone="t-pos" icon="circle-check">
            {t("live.present")}
          </Note>
        ) : (
          <>
            <Field id="live-code" label={t("live.code")} hint={wrongCode ? undefined : t("live.codeHint")}>
              <input
                id="live-code"
                className="in m live-code"
                maxLength={6}
                autoComplete="off"
                value={code}
                aria-invalid={wrongCode}
                aria-describedby={wrongCode ? "live-code-err" : undefined}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
            </Field>
            {wrongCode ? (
              <p id="live-code-err" className="tiny" style={{ color: "var(--danger)" }}>
                {t("live.wrongCode")}
              </p>
            ) : null}
            <Btn kind="primary" type="submit" disabled={sending || code.trim() === ""}>
              {t("live.send")}
            </Btn>
          </>
        )}
      </form>
      {live.agenda.length > 0 ? (
        <section className="card pad-s col" style={{ gap: 6 }} aria-labelledby="live-agenda">
          <b id="live-agenda">{t("live.agenda")}</b>
          <ol className="col live-agenda">
            {live.agenda.map((a, i) => (
              <li key={i} className="row" aria-current={a.now ? "step" : undefined}>
                <Icon name={a.now ? "circle-play" : "circle-dot"} size={15} style={{ color: a.now ? "var(--accent)" : "var(--fg-subtle)" }} />
                {a.title}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      {live.quiz !== null ? (
        <section className="card pad-s col live-quiz" style={{ gap: 8 }} aria-labelledby="live-quiz">
          <div className="row">
            <b className="grow" id="live-quiz">
              {t("live.quizBy", { name: live.quiz.by })}
            </b>
            <Chip tone="t-info">{t("live.live")}</Chip>
          </div>
          <p>{[live.quiz.title, live.quiz.questions === null ? null : t("live.questions", { n: live.quiz.questions }), live.quiz.minutes === null ? null : t("live.minutes", { n: live.quiz.minutes })].filter((x) => x !== null).join(" · ")}</p>
          {onQuiz !== undefined ? (
            <Btn kind="primary" icon="timer" onClick={onQuiz}>
              {t("live.openQuiz")}
            </Btn>
          ) : null}
        </section>
      ) : null}
      {live.materials.length > 0 ? (
        <section className="card pad-s col" style={{ gap: 6 }} aria-labelledby="live-mat">
          <b id="live-mat">{t("today.materials")}</b>
          {live.materials.map((m) =>
            m.url !== null ? (
              <a key={m.name} href={m.url} target="_blank" rel="noopener noreferrer" className="row" style={{ gap: 6 }}>
                <Icon name="file-text" size={15} />
                {m.name}
              </a>
            ) : (
              <span key={m.name} className="row" style={{ gap: 6 }}>
                <Icon name="file-text" size={15} />
                {m.name}
              </span>
            ),
          )}
        </section>
      ) : null}
      {onAsk === undefined ? null : (
      <form
        className="col"
        style={{ gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (ask.trim() === "") return;
          onAsk(ask.trim());
          setAsk("");
        }}
      >
        <Field id="live-ask" label={t("live.ask")}>
          <div className="row" style={{ gap: 8 }}>
            <input id="live-ask" className="in grow" placeholder={t("live.askPh")} value={ask} onChange={(e) => setAsk(e.target.value)} />
            <button type="submit" className="btn btn-icon" aria-label={t("live.sendAsk")} disabled={sending || ask.trim() === ""}>
              <Icon name="send" size={16} />
            </button>
          </div>
        </Field>
      </form>
      )}
    </>
  );
  const until = live.recording?.removeOn ?? (live.keepDays !== null ? addDays(zonedDay(live.startsAt, school.zone), live.keepDays) : null);
  const after = (
    <>
      <h1 className="h2">{t("live.ended", { n: live.n })}</h1>
      {live.recording !== null ? (
        <>
          <Note tone="t-acc" icon="circle-play">
            <b>{t("live.recUp")}</b> {until !== null ? <Fill text={t("live.recUntil")} parts={{ when: <Mono>{dayOf(locale, until)}</Mono> }} /> : t("live.recClass")}
          </Note>
          {live.recording.url !== null ? (
            <a className="btn btn-p" href={live.recording.url} target="_blank" rel="noopener noreferrer">
              <Icon name="circle-play" size={16} />
              {t("live.watch")}
            </a>
          ) : null}
        </>
      ) : live.recorded ? (
        <p className="sub">{t("live.recSoon")}</p>
      ) : null}
      <p className="tiny">{live.present ? t("live.attended") : t("live.notAttended")}</p>
    </>
  );
  return (
    <div className="live-panel">
      {head}
      <main id="main" className="col live-body">
        {step === "before" ? before : step === "during" ? during : after}
      </main>
    </div>
  );
}
