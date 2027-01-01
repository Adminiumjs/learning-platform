/**
 * S7 Today: one entry, three shapes (P1 S7, S7b, S7c).
 *
 * - `MyLearning` (S7): a creator's courses to continue, what they finished and
 *   their membership's credits. Also the academy's Learn.
 * - `AcademyToday` (S7b): the week's live class, the work due and the next unit
 *   to open.
 * - `SchoolToday` (S7c): a school student's day, its changes, work and messages.
 *
 * The week (sessions, work, changes, notices) is under a course and a class,
 * held through the course (LA1): a connected build draws it from the learner's held rows.
 */
import type { ReactNode } from "react";

import { NothingYet } from "../../../components/States.tsx";
import { courseIcon, type IconName } from "../../../components/icons.ts";
import { Avatar, Btn, Chip, Icon, Mono, Note } from "../../../components/ui.tsx";
import type { Catalogue } from "../../../data/catalogue.ts";
import { isFinished, type Agenda, type ClassChange, type Holding, type MyCertificate, type MyMembership, type School } from "../../../data/port.ts";
import { dateOf, dayOf, dayTimeOf, timeOf, weekdayOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n, type T } from "../../../i18n/index.tsx";
import type { MessageKey } from "../../../i18n/messages.ts";
import { Fill } from "../catalogue/parts.tsx";
import { dueFrom, isSession, joinable, liveNow, type DueItem, type NextLesson, type SessionItem } from "./agenda.ts";

export function Bar({ done, of, label }: { done: number; of: number; label: string }) {
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={of} aria-valuenow={done}>
      <span style={{ width: `${of === 0 ? 0 : Math.round((done / of) * 100)}%` }} />
    </div>
  );
}

const WAY: Record<Holding["way"], MessageKey> = {
  free: "learning.way.free",
  paid: "learning.way.paid",
  parts: "learning.way.parts",
  bundle: "learning.way.bundle",
  membership: "learning.way.membership",
  credit: "learning.way.credit",
  programme: "learning.way.programme",
  seat: "learning.way.seat",
  office: "learning.way.office",
  import: "learning.way.office",
};

export interface MyLearningProps {
  cat: Catalogue;
  school: School;
  holdings: readonly Holding[];
  certificates: readonly MyCertificate[];
  member: MyMembership | undefined;
  /** Where each held course picks up (by course id): absent while the outline waits (LA24). */
  next: Readonly<Record<string, NextLesson | null>>;
  /** The page's heading: "My learning", or the shape's Today on a build without the week. */
  title?: string;
  onResume: (courseId: string) => void;
  /** The certificate (S14, slice 6); absent until it is drawn. */
  onCertificate?: (code: string) => void;
  onUseCredit: () => void;
  onCourses: () => void;
}

export function MyLearning({ cat, school, holdings, certificates, member, next, title, onResume, onCertificate, onUseCredit, onCourses }: MyLearningProps) {
  const { t, locale } = useI18n();
  const plan = member === undefined ? undefined : cat.plans.find((p) => p.id === member.planId);
  const courseOf = (id: string) => cat.courses.find((c) => c.id === id);
  const going = holdings.filter((h) => h.state !== "ended" && courseOf(h.courseId) !== undefined && !isFinished(h));
  const finished = certificates.filter((c) => !c.revoked);
  // Finished without a certificate to show: the course gives none, or the school issues it after its own check.
  const plainly = holdings.filter((h) => h.state !== "ended" && isFinished(h) && courseOf(h.courseId) !== undefined && !finished.some((c) => c.courseId === h.courseId));
  const nextWords = (n: NextLesson | null | undefined): ReactNode => {
    if (n === undefined || n === null) return null;
    // A lesson the school left unnamed ("Lesson 4") is not named twice.
    if (n.open) return n.title === `Lesson ${String(n.position)}` ? n.title : t("learning.lesson", { n: n.position, title: n.title });
    return <Fill text={t("learning.opens")} parts={{ module: n.module, when: <Mono>{dayTimeOf(locale, n.opensAt, school.zone)}</Mono> }} />;
  };
  const cont = (
    <section className="card pad col" aria-labelledby="ml-cont">
      <h2 className="h2" id="ml-cont">
        {t("learning.continue")}
      </h2>
      {going.length === 0 ? (
        <NothingYet title={t("learning.nothing")} text={t("learning.nothingSub")} action={<Btn onClick={onCourses}>{t("learning.find")}</Btn>} />
      ) : (
        <div className="ml-grid">
          {going.map((h) => {
            const c = courseOf(h.courseId)!;
            const way = h.way === "credit" && plan !== undefined ? t("learning.way.creditOf", { plan: plan.name }) : t(WAY[h.way]);
            const line = nextWords(next[h.courseId]);
            return (
              <div key={h.courseId} className="card pad-s col" style={{ gap: 8 }}>
                <div className="row">
                  <Icon name={courseIcon(c.icon)} size={20} style={{ color: "var(--accent)" }} />
                  <b className="grow">{c.title}</b>
                </div>
                {h.lessonsOf !== null ? <Bar done={h.lessonsDone ?? 0} of={h.lessonsOf} label={t("learning.progressOf", { course: c.title })} /> : null}
                {line !== null ? <p className="sub">{line}</p> : null}
                <p className="tiny">
                  {h.lessonsOf !== null ? (
                    <Fill text={t("learning.progress")} parts={{ done: <Mono>{h.lessonsDone ?? 0}</Mono>, of: <Mono>{h.lessonsOf}</Mono>, way }} />
                  ) : (
                    way
                  )}
                </p>
                <Btn kind="primary" small icon="circle-play" onClick={() => onResume(h.courseId)}>
                  {t("learning.resume")}
                </Btn>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
  const done =
    finished.length + plainly.length === 0 ? null : (
      <section className="card pad col" aria-labelledby="ml-done">
        <h2 className="h3" id="ml-done">
          {t("learning.finished")}
        </h2>
        {finished.map((c) => (
          <div key={c.code ?? c.title} className="row">
            <Icon name="award" size={20} style={{ color: "var(--pos)" }} />
            <span className="grow">
              <b>{c.title}</b>
              <br />
              <span className="tiny">
                <Fill text={c.code === null ? t("learning.finishedOn") : t("learning.finishedCode")} parts={{ when: <Mono>{dateOf(locale, c.issuedOn)}</Mono>, code: <Mono>{c.code}</Mono> }} />
              </span>
            </span>
            {onCertificate !== undefined && c.code !== null ? (
              <Btn small onClick={() => onCertificate(c.code!)}>
                {t("learning.certificate")}
              </Btn>
            ) : null}
          </div>
        ))}
        {plainly.map((h) => {
          const c = courseOf(h.courseId)!;
          return (
            <div key={h.courseId} className="row">
              <Icon name="circle-check" size={20} style={{ color: "var(--pos)" }} />
              <span className="grow">
                <b>{c.title}</b>
                {h.finishedAt === null ? null : (
                  <>
                    <br />
                    <span className="tiny">
                      <Fill text={t("learning.finishedOn")} parts={{ when: <Mono>{dateOf(locale, zonedDay(h.finishedAt, school.zone))}</Mono> }} />
                    </span>
                  </>
                )}
              </span>
              <Btn small aria-label={t("learning.openCourse", { course: c.title })} onClick={() => onResume(h.courseId)}>
                {t("learning.open")}
              </Btn>
            </div>
          );
        })}
      </section>
    );
  const credits =
    member === undefined || plan === undefined || member.creditsLeft === null ? null : (
      <section className="card pad row" aria-label={plan.name}>
        <Icon name="ticket" size={20} style={{ color: "var(--accent)" }} />
        <span className="grow">
          <b>{plan.name}</b> ·{" "}
          <Fill text={member.creditsLeft === 1 ? t("learning.credit1") : t("learning.credits")} parts={{ n: <Mono>{member.creditsLeft}</Mono>, when: <Mono>{dayOf(locale, member.paidThrough ?? member.endsAt ?? "")}</Mono> }} />
        </span>
        {member.creditsLeft > 0 ? (
          <button type="button" className="link" onClick={onUseCredit}>
            {t("learning.useOne")}
          </button>
        ) : null}
      </section>
    );
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">{title ?? t("learning.title")}</h1>
      {cont}
      {done !== null || credits !== null ? (
        <div className="ml-grid">
          {done}
          {credits}
        </div>
      ) : null}
    </div>
  );
}

/** "A complaint e-mail" · "Thu 15 Oct, 23:59" · "Draft saved": one line of work due. */
function dueWords(t: T, d: DueItem): { icon: IconName; title: string; state: string } {
  switch (d.kind) {
    case "work":
      return { icon: "notebook-pen", title: d.title, state: d.draftSaved ? t("due.draft") : t("due.notStarted") };
    case "peer":
      return { icon: "users", title: t("due.peer", { title: d.title }), state: t("due.left", { n: d.left, of: d.of }) };
    case "quiz":
      return { icon: "timer", title: t("due.quiz", { title: d.title, n: d.nextAttempt }), state: d.attemptsLeft === 1 ? t("due.attempt1") : t("due.attempts", { n: d.attemptsLeft }) };
  }
}

/** The rows of work due (S7b "Due this week", and the school's Work list). */
export function DueRows({ school, items, onDue }: { school: School; items: readonly DueItem[]; onDue?: ((item: DueItem) => void) | undefined }) {
  const { t, locale } = useI18n();
  return (
    <ul className="dues">
      {items.map((d) => {
        const w = dueWords(t, d);
        const inner = (
          <>
            <Icon name={w.icon} size={18} style={{ color: "var(--accent)" }} />
            <span className="grow">
              <b>{w.title}</b>
              <br />
              <span className="tiny">
                <Mono>{dayTimeOf(locale, d.dueAt, school.zone)}</Mono> · {w.state}
              </span>
            </span>
            <Icon name="chevron-right" size={16} />
          </>
        );
        return (
          <li key={`${d.kind}-${d.id}`}>
            {onDue !== undefined ? (
              <button type="button" className="due-row" onClick={() => onDue(d)}>
                {inner}
              </button>
            ) : (
              <div className="due-row">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export interface AcademyTodayProps {
  school: School;
  agenda: Agenda;
  now: string;
  /** "Week 5 of 14", or null outside a term. */
  week: { week: number; of: number } | null;
  /** The next unit to open in the live class's course. */
  lock: { module: string; opensAt: string } | null;
  onLive: (sessionId: string) => void;
  /** A piece of work (S11, S12, S13: slices 5); absent until they are drawn. */
  onDue?: (item: DueItem) => void;
}

export function AcademyToday({ school, agenda, now, week, lock, onLive, onDue }: AcademyTodayProps) {
  const { t, locale } = useI18n();
  const today = zonedDay(now, school.zone);
  const s = liveNow(agenda.items, now);
  const due = dueFrom(agenda.items, now);
  const live =
    s === null ? null : (
      <section className="card pad col" aria-labelledby="t-live">
        <div className="row wrap" style={{ gap: 6 }}>
          {s.online ? (
            <Chip tone="t-info" icon="video">
              {t("kind.liveOnline")}
            </Chip>
          ) : null}
          {s.recorded ? (
            <Chip tone="t-warn" icon="circle-dot">
              {t("live.recordedChip")}
            </Chip>
          ) : null}
        </div>
        <h2 className="h2" id="t-live">
          {zonedDay(s.startsAt, school.zone) !== today ? t("today.nextLive") : Number(timeOf("en", s.startsAt, school.zone).slice(0, 2)) >= 17 ? t("today.tonight") : t("today.todayLive")}
        </h2>
        <p>
          {t("today.session", { class: s.className, n: s.n })} ·{" "}
          <Mono>
            {dayTimeOf(locale, s.startsAt, school.zone)}–{timeOf(locale, s.endsAt, school.zone)}
          </Mono>
        </p>
        {s.recorded ? <p className="tiny">{t("today.recordedHint")}</p> : null}
        <div className="row wrap">
          <Btn kind="primary" icon="video" onClick={() => onLive(s.id)}>
            {joinable(s, now) ? t("today.join") : t("today.opensAt", { time: timeOf(locale, s.startsAt, school.zone) })}
          </Btn>
          <Btn icon="paperclip" onClick={() => onLive(s.id)}>
            {t("today.materials")}
          </Btn>
        </div>
      </section>
    );
  const dueCard = (
    <section className="card pad col" aria-labelledby="t-due">
      <h2 className="h3" id="t-due">
        {t("today.due")}
      </h2>
      {due.length === 0 ? (
        <p className="sub">{t("today.nothingDue")}</p>
      ) : (
        <DueRows school={school} items={due} onDue={onDue} />
      )}
    </section>
  );
  const next =
    lock === null ? null : (
      <section className="card pad">
        <div className="lock">
          <Icon name="lock" size={16} />
          <span>
            <Fill text={t("learning.opens")} parts={{ module: lock.module, when: <Mono>{dayTimeOf(locale, lock.opensAt, school.zone)}</Mono> }} />
          </span>
        </div>
      </section>
    );
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="pageh">
        <h1 className="h1 grow">{t("nav.today")}</h1>
        {week !== null ? (
          <Chip icon="calendar-days">
            {t("today.week", { week: week.week, of: week.of })}
          </Chip>
        ) : null}
      </div>
      <div className="today-grid">
        <div className="col" style={{ gap: 16 }}>
          {live}
          {next}
        </div>
        {dueCard}
      </div>
    </div>
  );
}

/** A change to the timetable, in the words S7c and S15 use. */
export function ChangeNote({ change }: { change: ClassChange }) {
  const { t, locale } = useI18n();
  const day = <Mono>{dayOf(locale, change.on)}</Mono>;
  switch (change.kind) {
    case "room":
      return (
        <Note tone="t-warn" icon="door-open">
          <b>{t("change.roomLabel")}</b>{" "}
          <Fill text={change.usualRoom === null ? t("change.roomNew") : t("change.room")} parts={{ weekday: weekdayOf(locale, change.on), day, room: <b>{change.room}</b>, usual: change.usualRoom }} />
        </Note>
      );
    case "substitute":
      return (
        <Note tone="t-info" icon="user-round">
          <Fill text={t("change.substitute")} parts={{ who: <b>{t("change.teaches", { teacher: change.teacher ?? "", weekday: weekdayOf(locale, change.on) })}</b>, day }} />
        </Note>
      );
    default:
      return (
        <Note tone="t-warn" icon="calendar-x">
          <Fill text={change.kind === "time" ? t("change.time") : t("change.cancelled")} parts={{ class: change.className, day }} />
        </Note>
      );
  }
}

export interface SchoolTodayProps {
  school: School;
  /** The learner's first name, for the greeting. */
  name: string;
  agenda: Agenda;
  now: string;
  /** "Term 1 · week 5", or null outside a term. */
  term: { name: string; week: number } | null;
  /** A piece of work (S11, S13: slice 5); absent until it is drawn. */
  onWork?: (item: DueItem) => void;
}

export function SchoolToday({ school, name, agenda, now, term, onWork }: SchoolTodayProps) {
  const { t, locale } = useI18n();
  const today = zonedDay(now, school.zone);
  const sessions = agenda.items.filter(isSession);
  const todays = sessions.filter((s) => zonedDay(s.startsAt, school.zone) === today && s.endsAt > now);
  const nextOne: SessionItem | undefined = sessions.find((s) => zonedDay(s.startsAt, school.zone) > today);
  const classes = [...new Set(sessions.map((s) => s.className))];
  const work = dueFrom(agenda.items, now).filter((d) => d.kind !== "peer");
  const changes = agenda.changes.filter((c) => c.on >= today);
  const tt = (
    <section className="card pad col" aria-labelledby="t-day">
      <div className="row wrap">
        <h2 className="h2 grow" id="t-day">
          <Fill text={t("today.dayTitle")} parts={{ day: <Mono>{dayOf(locale, today)}</Mono> }} />
        </h2>
        {term !== null ? <Chip>{t("today.termWeek", { term: term.name, week: term.week })}</Chip> : null}
      </div>
      <p className="sub">
        {todays.length > 0
          ? todays.map((s) => (
              <span key={s.id}>
                <Fill text={t("today.classToday")} parts={{ class: s.className, time: <Mono>{`${timeOf(locale, s.startsAt, school.zone)}–${timeOf(locale, s.endsAt, school.zone)}`}</Mono>, room: s.room ?? t("kind.liveOnline") }} />{" "}
              </span>
            ))
          : classes.length === 1
            ? t("today.noClassOf", { class: classes[0]! })
            : t("today.noClass")}{" "}
        {todays.length === 0 && nextOne !== undefined ? <Fill text={t("today.next")} parts={{ when: <Mono>{dayTimeOf(locale, nextOne.startsAt, school.zone)}</Mono> }} /> : null}
      </p>
      {changes.map((c, i) => (
        <ChangeNote key={i} change={c} />
      ))}
    </section>
  );
  const workCard = (
    <section className="card pad col" aria-labelledby="t-work">
      <h2 className="h3" id="t-work">
        {t("nav.work")}
      </h2>
      {work.length === 0 ? <p className="sub">{t("today.nothingDue")}</p> : null}
      {work.map((d) => (
        <div key={`${d.kind}-${d.id}`} className="row">
          <Icon name={d.kind === "quiz" ? "timer" : "notebook-pen"} size={18} style={{ color: "var(--accent)" }} />
          <span className="grow">
            <b>{d.title}</b>
            <br />
            <span className="tiny">
              <Fill text={t("today.openUntil")} parts={{ when: <Mono>{dayTimeOf(locale, d.dueAt, school.zone)}</Mono> }} />
              {d.kind === "quiz" && d.minutes !== null ? ` · ${d.extraTime ? t("today.minutesExtra", { n: d.minutes }) : t("today.minutes", { n: d.minutes })}` : ""}
            </span>
          </span>
          {onWork !== undefined ? (
            <Btn kind="primary" small onClick={() => onWork(d)}>
              {t("today.start")}
            </Btn>
          ) : null}
        </div>
      ))}
    </section>
  );
  const msgs = (
    <section className="card pad col" aria-labelledby="t-msg">
      <h2 className="h3" id="t-msg">
        {t("nav.messages")}
      </h2>
      {agenda.notices.length === 0 ? <p className="sub">{t("today.noMessages")}</p> : null}
      {agenda.notices.map((n, i) => (
        <div key={i} className="row" style={{ alignItems: "flex-start" }}>
          <Avatar name={n.from} />
          <span className="grow">
            <b>{n.from}</b>
            <br />
            <span className="tiny">{n.body}</span>
          </span>
          <span className="tiny m">{zonedDay(n.at, school.zone) === today ? timeOf(locale, n.at, school.zone) : dayOf(locale, zonedDay(n.at, school.zone))}</span>
        </div>
      ))}
      {agenda.copyTo !== null ? (
        <p className="tiny">
          <Icon name="users" size={13} style={{ display: "inline", verticalAlign: -2 }} /> {t("today.copy", { name: agenda.copyTo })}
        </p>
      ) : null}
    </section>
  );
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">{t("today.hi", { name })}</h1>
      <div className="today-grid school">
        {tt}
        <div className="col" style={{ gap: 16 }}>
          {workCard}
          {msgs}
        </div>
      </div>
    </div>
  );
}
