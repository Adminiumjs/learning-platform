/**
 * S15 Schedule (P1 S15, S15f): the learner's week, Monday to Friday, as a grid
 * or a list (a list on a phone), the school's public holidays, and the private
 * calendar link. The academy calls it Schedule, the school Timetable.
 *
 * Sessions and work are rows of the learner's classes and courses (LA1); the calendar link is LA7's.
 */
import { useState } from "react";

import { Btn, Chip, Field, Icon, Mono, Note } from "../../../components/ui.tsx";
import type { TermBreak } from "../../../data/catalogue.ts";
import type { Agenda, AgendaItem, School } from "../../../data/port.ts";
import { addDays, dayOf, timeOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n, type T } from "../../../i18n/index.tsx";
import { ChangeNote } from "./Today.tsx";
import { isSession, whenOf } from "./agenda.ts";

type Tone = "info" | "warn" | "acc";

/** An item as a cell: its time, name, line under it and tone. */
function cellOf(t: T, i: AgendaItem): { name: string; sub: string; tone: Tone; recorded: boolean } {
  switch (i.kind) {
    case "session":
      return {
        name: t("today.session", { class: i.className, n: i.n }),
        sub: i.online ? (i.recorded ? t("schedule.onlineRecorded") : t("kind.liveOnline")) : i.room !== null ? t("schedule.inRoom", { room: i.room }) : t("kind.inPerson"),
        tone: i.online ? "info" : "acc",
        recorded: i.recorded,
      };
    case "peer":
      return { name: t("schedule.peerEnds"), sub: i.title, tone: "warn", recorded: false };
    case "work":
      return { name: t("schedule.workDue", { title: i.title }), sub: t("schedule.assignment"), tone: "warn", recorded: false };
    case "quiz":
      return { name: t("schedule.quizCloses", { title: i.title }), sub: t("schedule.quiz"), tone: "warn", recorded: false };
  }
}

export interface ScheduleProps {
  school: School;
  /** "Schedule" (academy) or "Timetable" (school). */
  title: string;
  agenda: Agenda;
  /** The week's Monday and today (`YYYY-MM-DD`, the school's days). */
  monday: string;
  today: string;
  /** "Week 5 of 14", or null outside a term. */
  week: { week: number; of: number } | null;
  holidays: readonly TermBreak[];
  /** Open the calendar link (S15f); absent while it waits (LA7). */
  onFeed?: () => void;
  /** The gallery draws a mode; the app starts on the week. */
  mode?: "week" | "list";
}

export default function Schedule({ school, title, agenda, monday, today, week, holidays, onFeed, mode: initial = "week" }: ScheduleProps) {
  const { t, locale } = useI18n();
  const [mode, setMode] = useState(initial);
  const days = [0, 1, 2, 3, 4].map((n) => addDays(monday, n));
  const dayOfItem = (i: AgendaItem) => zonedDay(whenOf(i), school.zone);
  const items = agenda.items.filter((i) => dayOfItem(i) >= monday && dayOfItem(i) <= addDays(monday, 6));
  const time = (i: AgendaItem) => timeOf(locale, whenOf(i), school.zone);
  const cell = (i: AgendaItem) => {
    const c = cellOf(t, i);
    return (
      <div key={`${i.kind}-${i.id}`} className={`ev ev-${c.tone}`}>
        <Mono>{time(i)}</Mono>
        <br />
        <b>{c.name}</b>
        <br />
        <span className="tiny">{c.sub}</span>
      </div>
    );
  };
  const changes = agenda.changes.filter((c) => c.on >= monday && c.on <= addDays(monday, 6));
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="pageh">
        <h1 className="h1 grow">{title}</h1>
        {week !== null ? (
          <Chip>
            {t("today.week", { week: week.week, of: week.of })}
          </Chip>
        ) : null}
        <div className="row sched-toggle" role="group" aria-label={t("schedule.view")} style={{ gap: 6 }}>
          <Btn small kind={mode === "week" ? "primary" : "plain"} aria-pressed={mode === "week"} onClick={() => setMode("week")}>
            {t("schedule.week")}
          </Btn>
          <Btn small kind={mode === "list" ? "primary" : "plain"} aria-pressed={mode === "list"} onClick={() => setMode("list")}>
            {t("schedule.list")}
          </Btn>
        </div>
        {onFeed !== undefined ? (
          <Btn small icon="calendar-plus" onClick={onFeed}>
            {t("feed.title")}
          </Btn>
        ) : null}
      </div>
      {changes.map((c, i) => (
        <ChangeNote key={i} change={c} />
      ))}
      <div className="sched" data-mode={mode}>
        <div className="sched-week">
          {days.map((d) => {
            const here = items.filter((i) => dayOfItem(i) === d);
            return (
              <div key={d} className={`card pad-s col sched-day${d === today ? " on" : ""}`} style={{ gap: 8 }} aria-current={d === today ? "date" : undefined}>
                <b className="m" style={{ fontSize: 13 }}>
                  {dayOf(locale, d)}
                </b>
                {here.length === 0 ? <span className="tiny">{t("schedule.nothing")}</span> : here.map(cell)}
              </div>
            );
          })}
        </div>
        <ul className="col sched-list" style={{ gap: 8 }}>
          {items.length === 0 ? <li className="sub">{t("schedule.nothingWeek")}</li> : null}
          {items.map((i) => {
            const c = cellOf(t, i);
            return (
              <li key={`${i.kind}-${i.id}`} className="card pad-s row">
                <span className="m sched-when">
                  {dayOf(locale, dayOfItem(i))}
                  <br />
                  {time(i)}
                </span>
                <span className="grow">
                  <b>{c.name}</b>
                  <br />
                  <span className="tiny">{c.sub}</span>
                </span>
                {isSession(i) && i.recorded ? (
                  <Chip tone="t-warn" icon="circle-dot">
                    {t("live.recordedChip")}
                  </Chip>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
      {holidays.length > 0 ? (
        <Note tone="t-n" icon="calendar-x">
          <b>{t("schedule.holidays")}</b>{" "}
          {holidays.map((h, i) => (
            <span key={h.id}>
              {i > 0 ? " · " : null}
              <Mono>{dayOf(locale, h.from)}</Mono>
            </span>
          ))}
          . {t("schedule.noClasses")}
        </Note>
      ) : null}
    </div>
  );
}

export interface FeedProps {
  /** The link, or null while it loads. */
  link: string | null;
  sending: boolean;
  onCopy: () => void;
  onReset: () => void;
  onClose?: () => void;
}

/** S15f: the private calendar link, to copy or reset. */
export function Feed({ link, sending, onCopy, onReset, onClose }: FeedProps) {
  const { t } = useI18n();
  const [sure, setSure] = useState(false);
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row">
        <h2 className="h2 grow" id="feed-title">
          {t("feed.title")}
        </h2>
        {onClose !== undefined ? (
          <button type="button" className="btn btn-q btn-icon" aria-label={t("feed.close")} onClick={onClose}>
            <Icon name="x" size={18} />
          </button>
        ) : null}
      </div>
      <p className="sub">{t("feed.sub")}</p>
      <Field id="feed" label={t("feed.link")}>
        <input id="feed" className="in m" value={link ?? ""} readOnly onFocus={(e) => e.currentTarget.select()} />
      </Field>
      <Note tone="t-warn" icon="triangle-alert">
        {t("feed.warn")}
      </Note>
      {sure ? (
        <Note tone="t-danger" icon="circle-alert">
          {t("feed.sure")}
        </Note>
      ) : null}
      <div className="row wrap">
        <Btn kind="primary" icon="copy" disabled={link === null} onClick={onCopy}>
          {t("feed.copy")}
        </Btn>
        <Btn
          kind="danger"
          disabled={link === null || sending}
          onClick={() => {
            if (!sure) {
              setSure(true);
              return;
            }
            setSure(false);
            onReset();
          }}
        >
          {sure ? t("feed.resetSure") : t("feed.reset")}
        </Btn>
      </div>
    </div>
  );
}
