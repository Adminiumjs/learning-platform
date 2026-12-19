/**
 * S11 Assignment (P1 S11, S11s): the brief with its due time from the school
 * (the learner's own, when the teacher gave more time), the learner's text,
 * Save draft and Hand in; asking for more time; the released mark.
 *
 * The brief and the learner's draft are held through the course (LA35); files
 * go up with the hand-in (LA50, scanned: D51). Asking for more time is served
 * today (`extensions`).
 */
import { useRef, useState } from "react";

import { MdBlocks, mdSections } from "../../../components/Md.tsx";
import { Btn, Chip, Field, Icon, IconBtn, Mono, Note } from "../../../components/ui.tsx";
import type { School, WorkView } from "../../../data/port.ts";
import { dayTimeOf, zonedDay, zonedInstant } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { markWords, scaleWords } from "../results/Grades.tsx";

/** Words in a text, as a word processor counts them. */
export const wordsIn = (text: string): number => (text.trim() === "" ? 0 : text.trim().split(/\s+/).length);

/** "in 2 days", "today", "tomorrow" or "" once past: from the school's day. */
export function untilWords(t: ReturnType<typeof useI18n>["t"], dueAt: string, now: string, zone: string): string {
  const days = Math.round((Date.parse(zonedDay(dueAt, zone)) - Date.parse(zonedDay(now, zone))) / 86_400_000);
  if (dueAt < now) return t("work.past");
  return days === 0 ? t("work.today") : days === 1 ? t("work.tomorrow") : t("work.inDays", { n: days });
}

export interface AssignmentProps {
  school: School;
  work: WorkView;
  now: string;
  sending: string | null;
  /** Whether files go with the work (LA50): the buttons are drawn only then. */
  filesOn: boolean;
  /** Asking for more time: absent where it is not offered. */
  onAskMore?: (until: string) => void;
  onSave: (body: string) => void;
  onHandIn: (body: string, files: readonly File[]) => void;
}

/** What `submissions.files` takes (D51): five files, 20 MB each. */
const ACCEPT = ".pdf,.doc,.docx,.odt,.xls,.xlsx,.ppt,.pptx,.zip,.txt,.png,.jpg,.jpeg,.mp3,.wav,.ogg";
const MAX_FILES = 5;
const MAX_BYTES = 20 * 1024 * 1024;

export default function Assignment({ school, work, now, sending, filesOn, onAskMore, onSave, onHandIn }: AssignmentProps) {
  const { t, locale } = useI18n();
  const [body, setBody] = useState(work.submission?.body ?? "");
  const [asking, setAsking] = useState(false);
  const [until, setUntil] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [tooBig, setTooBig] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const granted = work.extension?.state === "granted" ? work.extension.until : null;
  const due = granted ?? work.dueAt;
  const handedIn = work.submission !== null && work.submission.state !== "draft";
  const closed = due !== null && due < now && !work.lateAllowed;
  const sections = mdSections(work.instructions);

  const brief = (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="work-title">
      <div className="row wrap" style={{ gap: 6 }}>
        <Chip tone="t-acc" icon="notebook-pen">
          {t("work.assignment")}
        </Chip>
        {due !== null ? (
          <Chip tone={closed ? "t-n" : "t-warn"} icon="clock">
            {t("work.due")} {dayTimeOf(locale, due, school.zone)}
            {handedIn ? "" : ` · ${untilWords(t, due, now, school.zone)}`}
          </Chip>
        ) : null}
      </div>
      <h1 className="h1" id="work-title">
        {work.title}
      </h1>
      {sections.map((s, i) => (
        <section key={i} className="col" style={{ gap: 8 }}>
          {s.title !== null ? <h2 className="h3">{s.title}</h2> : null}
          <MdBlocks section={s} />
        </section>
      ))}
      <p className="tiny">{t("work.scale", { scale: scaleWords(t, work.scale, work.passMark) })}</p>
      {granted !== null ? (
        <Note tone="t-acc" icon="calendar-plus">
          {t("work.extended")} <Mono>{dayTimeOf(locale, granted, school.zone)}</Mono>.
        </Note>
      ) : work.extension?.state === "asked" ? (
        <Note tone="t-info" icon="hourglass">
          {t("work.extensionAsked")} <Mono>{dayTimeOf(locale, work.extension.until, school.zone)}</Mono>.
        </Note>
      ) : work.extension?.state === "refused" ? (
        <Note tone="t-n" icon="info">
          {t("work.extensionRefused")}
        </Note>
      ) : onAskMore !== undefined && !handedIn && !closed ? (
        asking ? (
          <form
            className="col"
            style={{ gap: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (until === "") return;
              onAskMore(zonedInstant(until, "23:59", school.zone));
              setAsking(false);
            }}
          >
            <Field id="more-until" label={t("work.untilWhen")} hint={t("work.teacherDecides")}>
              <input id="more-until" type="date" className="in" min={zonedDay(now, school.zone)} value={until} onChange={(e) => setUntil(e.target.value)} aria-describedby="more-until-h" required />
            </Field>
            <div className="row">
              <Btn small kind="quiet" onClick={() => setAsking(false)}>
                {t("talk.cancel")}
              </Btn>
              <Btn small kind="primary" type="submit" disabled={sending === "more" || until === ""}>
                {t("work.ask")}
              </Btn>
            </div>
          </form>
        ) : (
          <div>
            <Btn small kind="quiet" icon="calendar-plus" onClick={() => setAsking(true)}>
              {t("work.askMore")}
            </Btn>
          </div>
        )
      ) : null}
    </section>
  );

  const graded =
    work.grade !== null ? (
      <section className="card pad col" style={{ gap: 10 }} aria-labelledby="work-mark">
        <div className="row">
          <h2 className="h3 grow" id="work-mark">
            {t("work.yourMark")}
          </h2>
          {work.grade.mark !== null ? (
            <Chip tone="t-pos">
              <Mono>{markWords(work.grade.mark, work.grade.outOf, work.scale)}</Mono>
            </Chip>
          ) : null}
        </div>
        {work.grade.by !== null || work.passMark !== null ? (
          <p className="tiny">{[work.grade.by === null ? null : t("work.markedBy", { name: work.grade.by }), work.passMark === null ? null : t("grades.pass", { n: work.passMark })].filter((x) => x !== null).join(" · ")}</p>
        ) : null}
        {work.grade.comment !== null ? (
          <div className="card pad-s answer">
            <p dir="auto">{work.grade.comment}</p>
          </div>
        ) : null}
      </section>
    ) : null;

  const words = wordsIn(body);
  const hand = handedIn ? (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="work-yours">
      <h2 className="h3" id="work-yours">
        {t("work.yours")}
      </h2>
      <Note tone="t-pos" icon="circle-check">
        {t("work.handedIn")} <Mono>{dayTimeOf(locale, work.submission!.handedInAt ?? now, school.zone)}</Mono>
        {work.submission!.late ? ` · ${t("work.late")}` : ""}.
      </Note>
      <div className="card pad-s answer">
        <p dir="auto" className="pre">
          {work.submission!.body}
        </p>
      </div>
      {work.submission!.files.length > 0 ? (
        <ul className="files">
          {work.submission!.files.map((name, i) => (
            <li key={`${name}-${String(i)}`} className="row">
              <Icon name="paperclip" />
              <span dir="auto">{name}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  ) : (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="work-yours">
      <h2 className="h3" id="work-yours">
        {t("work.yours")}
      </h2>
      {closed ? (
        <Note tone="t-n" icon="lock">
          {t("work.closed")}
        </Note>
      ) : null}
      <Field
        id="work-text"
        label={t("work.text")}
        hint={
          <>
            {work.submission?.savedAt != null ? (
              <>
                {t("work.draftSaved")} {dayTimeOf(locale, work.submission.savedAt, school.zone)} ·{" "}
              </>
            ) : null}
            {words === 1 ? t("work.word1") : t("work.words", { n: words })}
          </>
        }
      >
        <textarea id="work-text" className="in work-text" value={body} onChange={(e) => setBody(e.target.value)} aria-describedby="work-text-h" disabled={closed} />
      </Field>
      {filesOn ? (
        <>
          <input
            ref={picker}
            type="file"
            hidden
            multiple
            accept={ACCEPT}
            onChange={(e) => {
              const picked = [...(e.target.files ?? [])];
              setTooBig(picked.some((f) => f.size > MAX_BYTES));
              setFiles([...files, ...picked.filter((f) => f.size <= MAX_BYTES)].slice(0, MAX_FILES - (work.submission?.files.length ?? 0)));
              e.target.value = "";
            }}
          />
          {files.length > 0 ? (
            <ul className="files">
              {files.map((file, i) => (
                <li key={`${file.name}-${String(i)}`} className="row">
                  <span className="grow" dir="auto">
                    {file.name}
                  </span>
                  <IconBtn icon="x" label={t("work.removeFile", { name: file.name })} onClick={() => setFiles(files.filter((_, j) => j !== i))} />
                </li>
              ))}
            </ul>
          ) : null}
          {tooBig ? (
            <Note tone="t-warn" icon="triangle-alert" alert>
              {t("work.tooBig")}
            </Note>
          ) : null}
          <div className="row wrap">
            <Btn icon="paperclip" disabled={closed || files.length >= MAX_FILES} onClick={() => picker.current?.click()}>
              {t("work.addFile")}
            </Btn>
          </div>
          <p className="tiny">{t("work.scanned")}</p>
        </>
      ) : null}
      {confirm ? (
        <div className="card pad-s col confirm" style={{ gap: 8 }} role="group" aria-labelledby="hand-in-q">
          <b id="hand-in-q">{t("work.sure")}</b>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn kind="quiet" onClick={() => setConfirm(false)}>
              {t("work.keepWriting")}
            </Btn>
            <Btn kind="primary" icon="send" disabled={sending !== null} onClick={() => onHandIn(body, files)}>
              {t("work.handInNow")}
            </Btn>
          </div>
        </div>
      ) : (
        <div className="row">
          <Btn disabled={closed || sending !== null || body.trim() === ""} onClick={() => onSave(body)}>
            {t("work.saveDraft")}
          </Btn>
          <span className="grow" />
          <Btn kind="primary" icon="send" disabled={closed || sending !== null || body.trim() === ""} onClick={() => setConfirm(true)}>
            {t("work.handIn")}
          </Btn>
        </div>
      )}
    </section>
  );

  return (
    <div className="work-grid">
      <div className="col" style={{ gap: 16 }}>
        {brief}
        {graded}
      </div>
      {hand}
    </div>
  );
}
