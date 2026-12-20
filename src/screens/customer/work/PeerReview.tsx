/**
 * S12 Peer review (P1 S12): one paragraph at a time, its author's name and
 * file names hidden; the rubric's questions answered Yes / Partly / Not yet
 * and one thing to improve. Feedback only, never a mark (D7): the teacher
 * gives the marks.
 *
 * Held through the course (LA1, LA35): the work's title and rubric, and the feedback sent.
 */
import { useState } from "react";

import { Btn, Chip, Field, Radio } from "../../../components/ui.tsx";
import type { PeerView, School } from "../../../data/port.ts";
import { dayTimeOf } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";

export interface PeerReviewProps {
  school: School;
  peer: PeerView;
  sending: boolean;
  onSend: (peerAssignmentId: string, answers: string[], improve: string) => void;
  onDone: () => void;
}

export default function PeerReview({ school, peer, sending, onSend, onDone }: PeerReviewProps) {
  const { t, locale } = useI18n();
  const done = peer.items.filter((i) => i.sent).length;
  const index = peer.items.findIndex((i) => !i.sent);
  const item = index < 0 ? null : peer.items[index]!;
  const [answers, setAnswers] = useState<string[]>([]);
  const [improve, setImprove] = useState("");
  const ready = item !== null && peer.questions.every((_, i) => answers[i] !== undefined) && improve.trim() !== "";

  const head = (
    <div className="row wrap" style={{ gap: 6 }}>
      <Chip tone="t-acc" icon="users">
        {t("peer.chip")}
      </Chip>
      {peer.endsAt !== null ? (
        <Chip tone="t-warn" icon="clock">
          {t("peer.ends")} {dayTimeOf(locale, peer.endsAt, school.zone)}
        </Chip>
      ) : null}
      <Chip>{t("peer.done", { done, of: peer.items.length })}</Chip>
    </div>
  );

  if (item === null)
    return (
      <section className="card pad col" style={{ gap: 12, maxWidth: 640 }} aria-labelledby="peer-title">
        {head}
        <h1 className="h1" id="peer-title">
          {peer.title}
        </h1>
        <p className="sub">{t("peer.allSent")}</p>
        <div>
          <Btn onClick={onDone}>{t("peer.back")}</Btn>
        </div>
      </section>
    );

  return (
    <div className="work-grid">
      <section className="card pad col" style={{ gap: 12 }} aria-labelledby="peer-title">
        {head}
        <h1 className="h1" id="peer-title">
          {peer.title}
        </h1>
        <p className="tiny">
          {t("peer.which", { n: index + 1, of: peer.items.length })} · {t("peer.hidden")}
        </p>
        <blockquote className="card pad-s answer" dir="auto">
          {item.body}
        </blockquote>
        {item.files.length > 0 ? (
          <div className="col" style={{ gap: 6 }}>
            <span className="lbl">{t("peer.files")}</span>
            <div className="row wrap" style={{ gap: 6 }}>
              {item.files.map((f) => (
                <Chip key={f} icon="paperclip">
                  {f}
                </Chip>
              ))}
            </div>
          </div>
        ) : null}
      </section>
      <form
        className="card pad col"
        style={{ gap: 12 }}
        aria-labelledby="peer-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ready) return;
          onSend(item.id, answers, improve.trim());
          setAnswers([]);
          setImprove("");
        }}
      >
        <h2 className="h3" id="peer-form">
          {t("peer.yours")}
        </h2>
        <p className="tiny">{t("peer.noName")}</p>
        {peer.questions.map((q, i) => (
          <fieldset key={q.text} className="col" style={{ border: "none", padding: 0, margin: 0, gap: 6 }}>
            <legend className="lbl">{q.text}</legend>
            <div className="row wrap">
              {q.levels.map((level) => (
                <Radio key={level} name={`peer-${item.id}-${String(i)}`} checked={answers[i] === level} onChange={() => setAnswers(Object.assign([...answers], { [i]: level }))} label={level} />
              ))}
            </div>
          </fieldset>
        ))}
        <Field id="peer-improve" label={t("peer.improve")}>
          <textarea id="peer-improve" className="in" maxLength={1000} value={improve} onChange={(e) => setImprove(e.target.value)} />
        </Field>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <Btn kind="primary" type="submit" icon="send" disabled={!ready || sending}>
            {t("peer.send")}
          </Btn>
        </div>
      </form>
    </div>
  );
}
