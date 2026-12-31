/**
 * Slice 8, the guardian's pages (P2): G1 My students, G1b switched, G2 the
 * student's read-only tabs (G2s), E the absence note, F the weekly summary,
 * and A becoming a guardian (two proofs, never by paying).
 *
 * Every door here is a guardian door (LA10, D45), served on a connected build as on the sample;
 * views yet; the sample draws them all from the student's own rows.
 */
import { useState, type ReactNode } from "react";

import { Tabs } from "../../components/Tabs.tsx";
import { Btn, Chip, Field, Icon, Mono, Note, Radio } from "../../components/ui.tsx";
import type { ClassChange, GuardianInvite, MyInvoice, School, WardCard, WardView, WardWeek } from "../../data/port.ts";
import { dayOf, dayTimeOf, money, spanOf, timeOf, zonedDay } from "../../i18n/format.ts";
import { InvoiceNotes } from "../customer/account/Money.tsx";
import { useI18n } from "../../i18n/index.tsx";
import ReportCard from "../customer/results/ReportCard.tsx";
import { markWords } from "../customer/results/Grades.tsx";
import { maskEmail } from "../customer/signInFlow.ts";
import { PrivacyLine } from "../customer/shared/Legal.tsx";

type T = ReturnType<typeof useI18n>["t"];
const first = (name: string) => name.split(/\s+/)[0] ?? name;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

const useDay = (zone: string) => {
  const { locale } = useI18n();
  return (iso: string) => dayOf(locale, iso.length === 10 ? iso : zonedDay(iso, zone));
};

/** The band under the header: one chip per student, and the read-only line (G1, G1b, G2). */
export function WardBand({ wards, selected, onSelect }: { wards: readonly WardCard[]; selected: string; onSelect: (id: string) => void }) {
  const { t } = useI18n();
  const on = wards.find((w) => w.id === selected) ?? wards[0];
  return (
    <div className="ward-band row wrap" style={{ gap: 8 }}>
      <div className="row" style={{ gap: 8 }} role="group" aria-label={t("g.students")}>
        {wards.map((w) => (
          <button key={w.id} type="button" className="ward-chip" aria-pressed={w.id === on?.id} onClick={() => onSelect(w.id)}>
            <span className="av av-s" aria-hidden="true">
              {initials(w.name)}
            </span>
            <b>{first(w.name)}</b>
            {w.className !== null ? <span className="tiny">{w.className}</span> : null}
          </button>
        ))}
      </div>
      {on !== undefined ? (
        <p className="tiny row" style={{ gap: 6 }}>
          <Icon name="eye" size={15} />
          {t("g.readOnly", { name: first(on.name) })}
        </p>
      ) : null}
    </div>
  );
}

const changeWords = (t: T, c: ClassChange) =>
  c.kind === "room" ? t("g.changeRoom", { room: c.room ?? "" }) : c.kind === "substitute" ? t("g.changeTeacher", { name: c.teacher ?? "" }) : c.kind === "cancelled" ? t("g.changeCancelled") : t("g.changeTime");

export interface StudentsProps {
  school: School;
  ward: WardView;
  /** Whether the absence note can be sent here. */
  canNote: boolean;
  sending: boolean;
  onApprove: (id: string, approve: boolean) => void;
  onAbsence: () => void;
  onStudent: () => void;
  onWeek: () => void;
  onOpenInvoice: (invoice: MyInvoice) => void;
}

/** G1 My students (and G1b, the same page for the other student). */
export function Students({ school, ward, canNote, sending, onApprove, onAbsence, onStudent, onWeek, onOpenInvoice }: StudentsProps) {
  const { t, locale } = useI18n();
  const day = useDay(school.zone);
  const name = first(ward.student.name);
  const nextLine =
    ward.next === null
      ? null
      : `${dayTimeOf(locale, ward.next.startsAt, school.zone)}${ward.classToday ? `–${timeOf(locale, ward.next.endsAt, school.zone)}` : ""}`;
  const absences = ward.attendance.filter((a) => a.mark === "absent" || a.mark === "excused");
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">{t("nav.students")}</h1>
      <div className="g-grid">
        <div className="col" style={{ gap: 16 }}>
          <section className="card pad col" style={{ gap: 10 }} aria-labelledby="g-today">
            <div className="row">
              <h2 id="g-today" className="h3 grow">
                {t("g.today", { name })}
              </h2>
              {ward.student.className !== null ? <Chip>{ward.student.className}</Chip> : null}
            </div>
            {ward.next === null ? (
              <p className="sub">{t("g.noClass")}</p>
            ) : ward.classToday ? (
              <p>
                {ward.student.className} · <Mono>{nextLine}</Mono>
                {ward.next.room !== null ? ` · ${ward.next.room}` : ""}
              </p>
            ) : (
              <p className="sub">
                {t("g.noClassToday")} <Mono>{nextLine}</Mono>
                {ward.next.room !== null ? (
                  <>
                    {" · "}
                    <b>{ward.next.room}</b>
                  </>
                ) : null}
                {ward.next.changed ? ` ${t("g.changed")}` : ""}
              </p>
            )}
            {ward.changes.slice(0, 1).map((c) => (
              <Note key={`${c.kind}${c.on}`} tone="t-warn" icon="door-open">
                {changeWords(t, c)} · {day(c.on)}
              </Note>
            ))}
            <div className="row wrap" style={{ gap: 8 }}>
              <Btn small kind="quiet" icon="eye" onClick={onStudent}>
                {t("g.open", { name })}
              </Btn>
              <Btn small kind="quiet" icon="calendar-days" onClick={onWeek}>
                {t("g.week")}
              </Btn>
            </div>
          </section>
          {ward.due.length > 0 ? (
            <section className="card pad col" style={{ gap: 10 }} aria-labelledby="g-due">
              <h2 className="h3" id="g-due">{t("g.due")}</h2>
              {ward.due.map((d) => (
                <div key={d.id} className="row" style={{ gap: 10 }}>
                  <Icon name="timer" size={18} />
                  <div className="grow">
                    <b>{d.title}</b>
                    <p className="tiny">
                      {t("g.openUntil")} <Mono>{dayTimeOf(locale, d.dueAt, school.zone)}</Mono>
                    </p>
                  </div>
                  <Chip>{d.started ? t("g.started") : t("g.notStarted")}</Chip>
                </div>
              ))}
            </section>
          ) : null}
          {ward.grades.length > 0 ? (
            <section className="card pad col" style={{ gap: 10 }} aria-labelledby="g-grades">
              <h2 className="h3" id="g-grades">{t("g.latestGrades")}</h2>
              <div className="tbl-box" style={{ border: "none" }} tabIndex={0} role="region" aria-labelledby="g-grades">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th scope="col">{t("g.item")}</th>
                      <th scope="col">{t("g.mark")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ward.grades.slice(0, 3).map((g) => (
                      <tr key={g.id}>
                        <td>{g.title}</td>
                        <td>
                          <Mono>{markWords(g.mark, g.outOf, g.scale)}</Mono>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
        <div className="col" style={{ gap: 16 }}>
          <section className={`card pad col ${ward.approvals.length > 0 ? "g-waiting" : ""}`} style={{ gap: 10 }} aria-labelledby="g-wait">
            <div className="row">
              <h2 id="g-wait" className="h3 grow">
                {t("g.waiting")}
              </h2>
              {ward.approvals.length > 0 ? <Chip tone="t-warn">{String(ward.approvals.length)}</Chip> : null}
            </div>
            {ward.approvals.length === 0 ? <p className="sub">{t("g.nothingWaiting")}</p> : null}
            {ward.approvals.map((a) => (
              <div key={a.id} className="card pad-s col g-waiting" style={{ gap: 8 }}>
                <p>
                  <b>
                    {t("g.asked", { name, title: a.title })} <Mono>{money(locale, a.currency, a.price)}</Mono>.
                  </b>
                </p>
                <p className="tiny">
                  {t("g.nothingCharged")} <Mono>{dayTimeOf(locale, a.askedAt, school.zone)}</Mono>
                </p>
                <div className="row" style={{ gap: 8 }}>
                  <Btn small kind="primary" disabled={sending} onClick={() => onApprove(a.id, true)}>
                    {t("g.approve")}
                  </Btn>
                  <Btn small disabled={sending} onClick={() => onApprove(a.id, false)}>
                    {t("g.decline")}
                  </Btn>
                </div>
              </div>
            ))}
          </section>
          <section className="card pad col" style={{ gap: 10 }} aria-labelledby="g-att">
            <h2 className="h3" id="g-att">{t("g.attendance")}</h2>
            <p>
              {absences.length === 0 ? t("g.noAbsence") : t(absences.length === 1 ? "g.absenceOne" : "g.absenceMany", { n: absences.length })}
              {absences.slice(0, 1).map((a) => (
                <span key={a.on}>
                  {" · "}
                  <Mono>{day(a.on)}</Mono>
                  {a.note !== null ? ` · ${a.note}` : ""}
                  {a.mine ? <span className="tiny"> {t("g.yourNote")}</span> : null}
                </span>
              ))}
            </p>
            {canNote ? (
              <Btn className="wide" icon="calendar-x" onClick={onAbsence}>
                {t("g.sendNote")}
              </Btn>
            ) : null}
          </section>
          {ward.invoices.length > 0 ? (
            <section className="card pad col" style={{ gap: 10 }} aria-labelledby="g-inv">
              <h2 className="h3" id="g-inv">{t("nav.invoices")}</h2>
              {ward.invoices.map((i) => (
                <div key={i.no} className="row wrap" style={{ gap: 10 }}>
                  <Mono>{i.no}</Mono>
                  <span className="grow">{i.what}</span>
                  <Mono>{money(locale, school.currency, i.amount)}</Mono>
                  <Chip tone={i.state === "paid" ? "t-pos" : "t-warn"}>{i.state === "paid" ? t("money.paidChip") : t("money.dueChip")}</Chip>
                  <div style={{ flexBasis: "100%" }}>
                    <InvoiceNotes invoice={i} zone={school.zone} currency={school.currency} onOpen={onOpenInvoice} />
                  </div>
                </div>
              ))}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export type StudentTab = "timetable" | "grades" | "attendance" | "messages";
export const STUDENT_TABS: readonly StudentTab[] = ["timetable", "grades", "attendance", "messages"];

export interface StudentProps {
  school: School;
  ward: WardView;
  tab: StudentTab;
  canNote: boolean;
  onTab: (tab: StudentTab) => void;
  onAbsence: () => void;
}

/** G2 the student, read-only, with its tabs (G2s). */
export function Student({ school, ward, tab, canNote, onTab, onAbsence }: StudentProps) {
  const { t, locale } = useI18n();
  const day = useDay(school.zone);
  const markTone = (m: string) => (m === "present" ? "t-pos" : m === "late" ? "t-info" : "t-warn");
  const markWord = (m: string) => (m === "present" ? t("g.present") : m === "late" ? t("g.late") : t("g.absent"));
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        <h1 className="h1 grow">{ward.student.name}</h1>
        {ward.student.className !== null ? <Chip>{[ward.student.className, ward.student.year].filter(Boolean).join(" · ")}</Chip> : null}
      </div>
      <Tabs
        id="g2"
        label={ward.student.name}
        items={[
          { key: "timetable", label: t("g.tabTimetable") },
          { key: "grades", label: t("g.tabGrades") },
          { key: "attendance", label: t("g.attendanceTab") },
          { key: "messages", label: t("nav.messages") },
        ]}
        selected={tab}
        onSelect={onTab}
      />
      <div role="tabpanel" id="g2-panel" aria-labelledby={`g2-${tab}`} className="col" style={{ gap: 10 }}>
        {tab === "timetable" ? (
          <div className="col g-one" style={{ gap: 8 }}>
            {ward.changes.length === 0 && ward.due.length === 0 && ward.next !== null ? (
              <div className="card pad-s row" style={{ gap: 14 }}>
                <Mono>{dayTimeOf(locale, ward.next.startsAt, school.zone)}</Mono>
                <span className="grow">
                  {ward.student.className}
                  {ward.next.room !== null ? ` · ${ward.next.room}` : ""}
                </span>
              </div>
            ) : null}
            {ward.changes.map((c) => (
              <div key={`${c.kind}${c.on}`} className="card pad-s row" style={{ gap: 14 }}>
                <Mono>{day(c.on)}</Mono>
                <span className="grow">
                  {c.className} · {c.kind === "room" ? `${c.room ?? ""} ${t("g.changed")}` : c.kind === "substitute" ? t("g.teaches", { name: c.teacher ?? "" }) : changeWords(t, c)}
                </span>
                <Chip tone={c.kind === "room" ? "t-warn" : "t-info"}>{t("g.changedChip")}</Chip>
              </div>
            ))}
            {ward.due.map((d) => (
              <div key={d.id} className="card pad-s row" style={{ gap: 14 }}>
                <Mono>{dayTimeOf(locale, d.dueAt, school.zone)}</Mono>
                <span className="grow">{t("g.closes", { title: d.title })}</span>
              </div>
            ))}
          </div>
        ) : null}
        {tab === "grades" ? (
          <>
            <h2 className="h3">{t("g.reportCards")}</h2>
            {ward.reportCards.length === 0 ? <p className="sub">{t("g.noReportCards")}</p> : null}
            {ward.reportCards.map((c) => (
              <div key={c.id} className="g-report">
                <ReportCard school={school} card={c} student={ward.student.name} />
              </div>
            ))}
            {ward.nextReportBy !== null ? <p className="tiny">{t("g.nextReport", { day: day(ward.nextReportBy) })}</p> : null}
          </>
        ) : null}
        {tab === "attendance" ? (
          <div className="col g-one" style={{ gap: 10 }}>
            <div className="tbl-box" tabIndex={0} role="region" aria-label={t("g.attendanceTab")}>
              <table className="tbl">
                <thead>
                  <tr>
                    <th scope="col">{t("g.day")}</th>
                    <th scope="col">{t("g.mark")}</th>
                    <th scope="col">{t("g.note")}</th>
                  </tr>
                </thead>
                <tbody>
                  {ward.attendance.map((a) => (
                    <tr key={a.on}>
                      <td>
                        <Mono>{day(a.on)}</Mono>
                      </td>
                      <td>
                        <Chip tone={markTone(a.mark)}>{markWord(a.mark)}</Chip>
                      </td>
                      <td>{a.note !== null ? `${a.note}${a.mine ? ` · ${t("g.yourNoteShort")}` : ""}` : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {canNote ? (
              <Btn className="wide" icon="calendar-x" onClick={onAbsence}>
                {t("g.sendNote")}
              </Btn>
            ) : null}
          </div>
        ) : null}
        {tab === "messages" ? (
          <div className="col g-one" style={{ gap: 8 }}>
            <p className="tiny">{t("g.copies", { name: first(ward.student.name) })}</p>
            {ward.conversations.length === 0 ? <p className="sub">{t("g.noMessages")}</p> : null}
            {ward.conversations.map((c) => {
              const last = c.messages[c.messages.length - 1];
              return (
                <div key={c.id} className="card pad-s row" style={{ gap: 12 }}>
                  <span className="av av-s" aria-hidden="true">
                    {initials(c.with ?? "")}
                  </span>
                  <div className="grow">
                    <b>{c.with ?? t("g.theSchool")}</b> <span className="tiny">· {c.subject}</span>
                    {last !== undefined ? <p className="tiny">{last.body}</p> : null}
                  </div>
                  {last !== undefined ? <Mono>{dayOf(locale, zonedDay(last.at, school.zone))}</Mono> : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export interface AbsenceProps {
  name: string;
  /** The next class days to choose from. */
  days: readonly string[];
  sending: boolean;
  sent: { sentAt: string; to: string | null } | null;
  zone: string;
  onSend: (on: string, reason: "absent" | "family" | "other", note: string) => void;
}

/** E the absence note: the day, a reason, no health details; then Sent. */
export function AbsenceNote({ name, days, sending, sent, zone, onSend }: AbsenceProps) {
  const { t, locale } = useI18n();
  const [on, setOn] = useState(days[0] ?? "");
  const [reason, setReason] = useState<"absent" | "family" | "other">("family");
  const [note, setNote] = useState("");
  if (sent !== null)
    return (
      <Note tone="t-pos" icon="circle-check">
        <b>{t("g.sent")}</b> {sent.to !== null ? t("g.sentTo", { name: sent.to }) : t("g.sentOffice")} <Mono>{dayTimeOf(locale, sent.sentAt, zone)}</Mono>.
      </Note>
    );
  return (
    <form
      className="col"
      style={{ gap: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (on !== "") onSend(on, reason, note);
      }}
    >
      <h2 className="h3" id="sheet-title">{t("g.willBeAbsent", { name: first(name) })}</h2>
      <Field id="ab-day" label={t("g.day")}>
        <select id="ab-day" className="in" value={on} onChange={(e) => setOn(e.target.value)}>
          {days.map((d) => (
            <option key={d} value={d}>
              {`${dayOf(locale, d)} ${d.slice(0, 4)}`}
            </option>
          ))}
        </select>
      </Field>
      <fieldset className="col" style={{ gap: 6, border: "none", padding: 0, margin: 0 }}>
        <legend className="lbl">{t("g.reason")}</legend>
        {(["absent", "family", "other"] as const).map((r) => (
          <Radio key={r} name="ab-reason" checked={reason === r} onChange={() => setReason(r)} label={t(`g.reason.${r}`)} />
        ))}
      </fieldset>
      <Field id="ab-note" label={t("g.noteOptional")} hint={<PrivacyLine>{t("legal.absenceLine", { name })}</PrivacyLine>}>
        <textarea id="ab-note" aria-describedby="ab-note-h" className="in" rows={4} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="row">
        <span className="grow" />
        <Btn type="submit" kind="primary" icon="send" disabled={sending || on === ""}>
          {t("g.send")}
        </Btn>
      </div>
    </form>
  );
}

/** E Seen: the teacher saw the note. */
export const SeenNote = ({ by }: { by: string }) => {
  const { t } = useI18n();
  return (
    <div className="card pad-s row" style={{ gap: 10 }}>
      <span className="av av-s" aria-hidden="true">
        {initials(by)}
      </span>
      <span className="grow">
        <b>{by}</b> {t("g.sawNote")}
      </span>
      <Chip tone="t-pos" icon="check">
        {t("g.seen")}
      </Chip>
    </div>
  );
};

/** F the weekly summary, the page its e-mail links to. */
export function Week({ school, week }: { school: School; week: WardWeek }) {
  const { t, locale } = useI18n();
  const day = useDay(school.zone);
  const span = spanOf(locale, week.from, week.to);
  const tile = (label: string, value: ReactNode) => (
    <div className="card pad col" style={{ gap: 4 }}>
      <span className="tiny">{label}</span>
      <b>{value}</b>
    </div>
  );
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">
        {t("g.weekOf", { name: first(week.student.name) })} · <Mono>{span}</Mono>
      </h1>
      <div className="g-tiles">
        {tile(
          t("g.attendance1"),
          <>
            <Mono>{t("g.ofClasses", { n: week.present, of: week.classes })}</Mono>
          </>,
        )}
        {tile(t("g.work"), `${t("g.handedIn", { n: week.handedIn })}${week.due.length > 0 ? ` · ${t("g.dueN", { n: week.due.length, titles: week.due.join(", ") })}` : ""}`)}
        {tile(
          t("g.newGrades"),
          week.grades.length === 0 ? (
            t("g.none")
          ) : (
            <>
              {week.grades.map((g, i) => (
                <span key={g.title}>
                  {i > 0 ? " · " : ""}
                  {g.title}: <Mono>{markWords(g.mark, g.outOf, g.outOf === 20 ? "twenty" : "percent")}</Mono>
                </span>
              ))}
            </>
          ),
        )}
      </div>
      <section className="card pad col" style={{ gap: 8 }} aria-labelledby="g-notices">
        <h2 className="h3" id="g-notices">{t("g.notices")}</h2>
        {week.changes.length === 0 ? <p className="sub">{t("g.noNotices")}</p> : null}
        <p>
          {week.changes.map((c, i) => (
            <span key={`${c.kind}${c.on}`}>
              {i > 0 ? " " : ""}
              {changeWords(t, c)} · <Mono>{day(c.on)}</Mono>.
            </span>
          ))}
        </p>
      </section>
    </div>
  );
}

export type InviteStep = { kind: "email" } | { kind: "code"; email: string; triesLeft: number | null };

export interface InviteProps {
  invite: GuardianInvite | null;
  zone: string;
  step: InviteStep;
  sending: boolean;
  onEmail: (email: string) => void;
  onCode: (code: string) => void;
}

/** P2 A: becoming a guardian, two proofs, never by paying. */
export function Invite({ invite, zone, step, sending, onEmail, onCode }: InviteProps) {
  const { t, locale } = useI18n();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  if (invite === null)
    return (
      <div className="col g-narrow" style={{ gap: 12 }}>
        <h1 className="h1">{t("g.buyingFor")}</h1>
        <p className="sub">{t("g.payingNever")}</p>
      </div>
    );
  const name = first(invite.student);
  const anon = invite.student === "";
  if (invite.ended)
    return (
      <div className="col g-narrow" style={{ gap: 12 }}>
        <Note tone="t-n" icon="circle-x">
          {t("g.inviteEnded")}
        </Note>
      </div>
    );
  if (invite.proved !== null) {
    const on = dayOf(locale, zonedDay(invite.proved.on, zone));
    return (
      <div className="col g-narrow" style={{ gap: 12 }}>
        <h1 className="h1">{invite.proved.waitingFor === "office" ? t("g.waitingSchool") : t("g.waitingFor", { name })}</h1>
        <Note tone="t-info" icon="hourglass">
          {invite.proved.waitingFor === "office" ? (
            <>
              {t("g.confirmedOn")} (<Mono>{on}</Mono>). <b>{t("g.schoolChecks", { school: invite.school })}</b>
              {t("g.thenMail")}
            </>
          ) : (
            <>
              {t("g.confirmed")} <b>{t("g.decides", { name })}</b> {t("g.decidesRest")}
            </>
          )}
        </Note>
        {invite.proved.waitingFor === "office" ? <p className="tiny">{t("g.untilThen", { name })}</p> : null}
      </div>
    );
  }
  if (step.kind === "code")
    return (
      <form
        className="col g-narrow"
        style={{ gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          onCode(code);
        }}
      >
        <h1 className="h1">{t("g.enterCode")}</h1>
        <p className="sub">{t("g.codeSent", { email: maskEmail(step.email) })}</p>
        <Field id="gi-code" label={t("signin.code")}>
          <input id="gi-code" className="in mono code-in" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
        </Field>
        {step.triesLeft !== null ? (
          <Note tone="t-danger" icon="circle-x" alert>
            {t("g.wrongCode", { n: step.triesLeft })}
          </Note>
        ) : null}
        <Btn type="submit" kind="primary" className="wide" disabled={sending || code.trim() === ""}>
          {t("g.confirm")}
        </Btn>
      </form>
    );
  return (
    <form
      className="col g-narrow"
      style={{ gap: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        onEmail(email);
      }}
    >
      {/* Signed out, the page reads nothing of the link: it names no student to whoever holds the address (T17). */}
      <h1 className="h1">{anon ? t("g.followAnon") : t("g.follow", { name })}</h1>
      <p className="sub">{anon ? t("g.invitedAnon", { school: invite.school }) : t("g.invited", { school: invite.school, student: invite.student })}</p>
      <Field id="gi-email" label={t("g.yourEmail")} hint={<PrivacyLine>{anon ? t("legal.proveLineAnon") : t("legal.proveLine", { name })}</PrivacyLine>}>
        <input id="gi-email" aria-describedby="gi-email-h" className="in" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Btn type="submit" kind="primary" className="wide" disabled={sending || email.trim() === ""}>
        {t("g.sendCode")}
      </Btn>
      <p className="tiny">{anon ? t("g.followMeansAnon") : t("g.followMeans", { name })}</p>
    </form>
  );
}
