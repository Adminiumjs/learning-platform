/**
 * E13 Attendance (teachers, assistants, the office, the head, the owner; comps P3 E13 and Marta's daily view E13m,
 * `designs/plan-92/build/p3.mjs:121–126`). A class's last sessions held, one column each, every cell a button that
 * moves the mark on (present, late, absent, excused) and says what it holds; a session's totals; or one session as a
 * list (the school's daily view). The absence notes of the class's students, from a guardian or the student (D21: no
 * reason needed), each marked seen. Map: `workplan/92-t15b/3-attendance.md`.
 */
import { useEffect, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { Page, Picker } from "../../staff/Frame.tsx";
import { dayIn, fmtDay, fmtTime } from "../../staff/format.ts";
import { Avatar, Btn, Card, Chip, Failed, Icon, Loading, Mono, Note, Table, Tabs, type Tone } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";
import { classLabel, classStudents, errText, myClasses, nowOf, rowsIf, same, str, type Reach } from "./teach.ts";

export interface AttendanceData extends Reach {
  members: Row[];
  people: Row[];
  sessions: Row[];
  attendance: Row[];
  notes: Row[];
}

export async function loadAttendance(port: StaffPort): Promise<AttendanceData> {
  const refs = ["staff", "course_staff", "class_staff", "courses", "classes", "class_members", "people", "sessions", "attendance", "absence_notes"] as const;
  const [staff, courseStaff, classStaff, courses, classes, members, people, sessions, attendance, notes] = await Promise.all(refs.map((r) => rowsIf(port, r)));
  return { staff: staff!, courseStaff: courseStaff!, classStaff: classStaff!, courses: courses!, classes: classes!, members: members!, people: people!, sessions: sessions!, attendance: attendance!, notes: notes! };
}

export const MARKS = ["present", "late", "absent", "excused"] as const;
export type Mark = (typeof MARKS)[number];
/** The next mark a cell moves to: nothing yet → present → late → absent → excused → present. */
export const nextMark = (m: Mark | null): Mark => (m === null ? "present" : MARKS[(MARKS.indexOf(m) + 1) % MARKS.length]!);
export const TONE: Record<Mark, Tone> = { present: "t-pos", late: "t-warn", absent: "t-danger", excused: "t-n" };

/** How many sessions the grid shows (the comp's five). */
export const GRID = 5;

/** A class's sessions held by `now` (not cancelled), oldest first. */
export function heldSessions(d: AttendanceData, classId: unknown, now: string): Row[] {
  return d.sessions
    .filter((s) => same(s["class_id"], classId) && s["state"] !== "cancelled" && str(s["starts_at"]) <= now)
    .sort((a, b) => str(a["starts_at"]).localeCompare(str(b["starts_at"])));
}

export const markOf = (d: AttendanceData, sessionId: unknown, personId: unknown): Mark | null => {
  const m = d.attendance.find((a) => same(a["session_id"], sessionId) && same(a["person_id"], personId))?.["mark"];
  return MARKS.includes(m as Mark) ? (m as Mark) : null;
};

/** The note that covers a student's day (`YYYY-MM-DD`), if any. */
export const noteFor = (d: AttendanceData, personId: unknown, day: string) =>
  d.notes.find((n) => same(n["person_id"], personId) && str(n["from_on"]) <= day && day <= (str(n["to_on"]) || str(n["from_on"])));

export interface SessionTotals {
  in: number;
  of: number;
  late: number;
  absent: number;
  /** Absent or excused with a note covering the day. */
  withNote: number;
  unmarked: number;
}

export function totalsOf(d: AttendanceData, session: Row, students: readonly Row[], zone: string): SessionTotals {
  const day = dayIn(str(session["starts_at"]), zone);
  const marks = students.map((p) => ({ p, m: markOf(d, session["id"], p["id"]) }));
  return {
    in: marks.filter((x) => x.m === "present" || x.m === "late").length,
    of: students.length,
    late: marks.filter((x) => x.m === "late").length,
    absent: marks.filter((x) => x.m === "absent" || x.m === "excused").length,
    withNote: marks.filter((x) => (x.m === "absent" || x.m === "excused") && noteFor(d, x.p["id"], day) !== undefined).length,
    unmarked: marks.filter((x) => x.m === null).length,
  };
}

/** Mark a student for a session, as staff (`by: staff`); the session names the class (Adminium copies it in). */
export async function markAttendance(port: StaffPort, d: AttendanceData, sessionId: unknown, personId: unknown, mark: Mark): Promise<Row> {
  const was = d.attendance.find((a) => same(a["session_id"], sessionId) && same(a["person_id"], personId));
  if (was !== undefined) return port.update("attendance", was["id"], { mark, by: "staff" });
  const session = d.sessions.find((s) => same(s["id"], sessionId));
  // The sample keeps no copy rules: it is given the class the server would copy in.
  const extra = port.source === "sample" && session !== undefined ? { class_id: session["class_id"], session_at: session["starts_at"] } : {};
  return port.create("attendance", { session_id: sessionId, person_id: personId, mark, by: "staff", ...extra });
}

/** Mark an absence note seen, by this person, now. */
export async function seeNote(port: StaffPort, note: Row, now: string, t: T): Promise<Row> {
  if (str(note["seen_at"]) !== "") throw new Error(t("e13.alreadySeen"));
  return port.update("absence_notes", note["id"], { seen_by: port.me().id, seen_at: now });
}

/** The notes of a class's students, newest first: from a guardian (their name) or the student. */
export function classNotes(d: AttendanceData, students: readonly Row[], fromDay: string): Row[] {
  const ids = new Set(students.map((p) => str(p["id"])));
  return d.notes.filter((n) => ids.has(str(n["person_id"])) && (str(n["to_on"]) || str(n["from_on"])) >= fromDay).sort((a, b) => str(b["created_at"]).localeCompare(str(a["created_at"])));
}

type View = "grid" | "day";

export default function Attendance({ port, preload, classId: startClass = null, view: startView = null }: ScreenProps & { preload?: AttendanceData; classId?: string | null; view?: View | null }) {
  const { t } = useI18n();
  const [d, setD] = useState<AttendanceData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(startClass);
  const [view, setView] = useState<View | null>(startView);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const me = port.me();

  const load = () => {
    setError(null);
    loadAttendance(port)
      .then(setD)
      .catch((e: unknown) => setError(errText(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("staffnav.attendance");
  if (me.role === "finance" || me.role === "instructor") return <Page title={title}>{<Note>{t("e13.notYours")}</Note>}</Page>;
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;
  const zone = port.zone();
  const today = port.today();
  const now = nowOf(port);
  const classes = myClasses(d, me);
  const cls = d.classes.find((c) => same(c["id"], classId ?? classes[0]?.["id"]));
  if (cls === undefined) return <Page title={title}>{<Note>{t("e6.noClasses")}</Note>}</Page>;
  const label = classLabel(cls, d.courses);
  const students = classStudents(cls["id"], d.members, d.people, today);
  const held = heldSessions(d, cls["id"], now);
  // A school's class (a year group) opens on the day's list; a course's class on the grid (E13m / E13).
  const shown: View = view ?? (cls["year_level_id"] !== null && cls["year_level_id"] !== undefined ? "day" : "grid");
  const canMark = me.can("attendance", "create") && me.can("attendance", "update");
  const canSee = me.can("absence_notes", "update");
  const nameOf = (id: unknown) => str(d.people.find((p) => same(p["id"], id))?.["name"]);
  const picker = <Picker label={t("e6.class")} value={str(cls["id"])} options={classes.map((c) => ({ key: str(c["id"]), label: classLabel(c, d.courses) }))} onPick={(k) => (setClassId(k), setView(null), setProblem(null))} />;
  const tabs = <Tabs label={t("e13.views")} selected={shown} onSelect={setView} tabs={[{ key: "grid", label: t("e13.grid") }, { key: "day", label: t("e13.day") }]} />;
  const markWords = (m: Mark | null) => (m === null ? t("e13.notYet") : t(`e13.mark.${m}` as never));

  const write = (sessionId: unknown, person: Row, mark: Mark) => {
    setBusy(true);
    setProblem(null);
    markAttendance(port, d, sessionId, person["id"], mark)
      .then(() => {
        say(t("e13.marked", { name: str(person["name"]), mark: markWords(mark) }));
        load();
      })
      .catch((e: unknown) => setProblem(errText(e)))
      .finally(() => setBusy(false));
  };

  const totalsLine = (s: Row) => {
    const x = totalsOf(d, s, students, zone);
    return (
      <p className="tiny">
        {t("e13.session", { n: str(s["n"]) })}: <Mono>{String(x.in)}</Mono> {t("e12.of")} <Mono>{String(x.of)}</Mono> {t("e13.in")} · <Mono>{String(x.late)}</Mono> {t("e13.lateWord")} · <Mono>{String(x.absent)}</Mono>{" "}
        {x.withNote > 0 ? t("e13.absentNote", { n: x.withNote }) : t("e13.absentWord")}
        {x.unmarked > 0 ? ` · ${t("e13.unmarked", { n: x.unmarked })}` : ""}
      </p>
    );
  };

  let body;
  if (held.length === 0) body = <Card title={label}>{<p className="sub">{t("e13.noSessions")}</p>}</Card>;
  else if (shown === "grid") {
    const cols = held.slice(-GRID);
    const first = cols[0]!, last = cols[cols.length - 1]!;
    body = (
      <Card title={t("e13.gridTitle", { cls: label, from: str(first["n"]), to: str(last["n"]) })}>
        <Table
          label={t("e13.gridLabel")}
          cols={[t("e6.student"), ...cols.map((s) => <span title={`${fmtDay(str(s["starts_at"]), zone)}, ${fmtTime(str(s["starts_at"]), zone)}`}>{str(s["n"])}</span>)]}
          rowKey={(i) => str(students[i]!["id"])}
          rows={students.map((p) => [
            <b>{str(p["name"])}</b>,
            ...cols.map((s) => {
              const m = markOf(d, s["id"], p["id"]);
              const note = (m === "absent" || m === "excused") && noteFor(d, p["id"], dayIn(str(s["starts_at"]), zone)) !== undefined;
              const words = `${markWords(m)}${note ? ` · ${t("e13.withNote")}` : ""}`;
              const shownMark = m === null ? <span className="tiny">—</span> : m === "present" ? <span style={{ color: "var(--pos)" }}><Icon name="check" size={16} /></span> : <Chip tone={TONE[m]}>{words}</Chip>;
              return canMark ? (
                <button type="button" className="cell-btn" disabled={busy} aria-label={t("e13.cellLabel", { name: str(p["name"]), n: str(s["n"]), mark: words, next: markWords(nextMark(m)) })} onClick={() => write(s["id"], p, nextMark(m))}>
                  {shownMark}
                </button>
              ) : (
                <span>
                  <span aria-hidden="true">{shownMark}</span>
                  <span className="vh">{words}</span>
                </span>
              );
            }),
          ])}
        />
        {totalsLine(last)}
        <p className="tiny">{canMark ? t("e13.cellHelp") : t("e13.readOnly")}</p>
      </Card>
    );
  } else {
    const s = held[held.length - 1]!;
    const day = dayIn(str(s["starts_at"]), zone);
    body = (
      <Card title={t("e13.dayTitle", { cls: label, day: fmtDay(str(s["starts_at"]), zone), time: fmtTime(str(s["starts_at"]), zone) })}>
        <Table
          label={t("e13.dayLabel")}
          cols={[t("e6.student"), t("e13.markCol")]}
          rowKey={(i) => str(students[i]!["id"])}
          rows={students.map((p) => {
            const m = markOf(d, s["id"], p["id"]);
            const note = noteFor(d, p["id"], day);
            const words = `${markWords(m)}${note !== undefined && (m === "absent" || m === "excused") ? ` · ${note["guardian_id"] !== null && note["guardian_id"] !== undefined ? t("e13.guardianNote") : t("e13.studentNote")}` : ""}`;
            return [
              <b>{str(p["name"])}</b>,
              canMark ? (
                <div role="radiogroup" aria-label={t("e13.markFor", { name: str(p["name"]) })} className="row wrap" style={{ gap: 6 }}>
                  {MARKS.map((k) => (
                    <button key={k} type="button" role="radio" aria-checked={m === k} disabled={busy} className={`btn btn-sm${m === k ? " btn-p" : " btn-q"}`} onClick={() => m !== k && write(s["id"], p, k)}>
                      {markWords(k)}
                    </button>
                  ))}
                  {note !== undefined ? <Chip tone="t-warn">{note["guardian_id"] !== null && note["guardian_id"] !== undefined ? t("e13.guardianNote") : t("e13.studentNote")}</Chip> : null}
                </div>
              ) : (
                <Chip tone={m === null ? "t-n" : TONE[m]}>{words}</Chip>
              ),
            ];
          })}
        />
        {totalsLine(s)}
      </Card>
    );
  }

  const notes = classNotes(d, students, held.length > 0 ? dayIn(str(held[Math.max(0, held.length - GRID)]!["starts_at"]), zone) : today);
  const notesCard = me.can("absence_notes", "read") ? (
    <Card title={t("e13.notes")}>
      {notes.length === 0 ? (
        <p className="tiny">{t("e13.noNotes")}</p>
      ) : (
        notes.map((n) => {
          const fromGuardian = n["guardian_id"] !== null && n["guardian_id"] !== undefined;
          const who = fromGuardian ? nameOf(n["guardian_id"]) : nameOf(n["person_id"]);
          const student = nameOf(n["person_id"]).split(" ")[0]!;
          const seen = str(n["seen_at"]) !== "";
          const days = str(n["to_on"]) !== "" && str(n["to_on"]) !== str(n["from_on"]) ? `${fmtDay(str(n["from_on"]), zone)} – ${fmtDay(str(n["to_on"]), zone)}` : fmtDay(str(n["from_on"]), zone);
          return (
            <div key={str(n["id"])} className="col" style={{ gap: 4 }}>
              <div className="row wrap">
                <Avatar name={who} size={26} />
                <span className="grow">
                  <b>{who}</b>
                  {fromGuardian ? ` ${t("e13.for", { name: student })}` : ""} · <Mono>{days}</Mono> · {t(`e13.reason.${str(n["reason"]) || "absent"}` as never)}
                  {str(n["note"]) !== "" ? ` · ${str(n["note"])}` : ""}
                </span>
                {seen ? (
                  <Chip tone="t-n" icon="check">
                    {t("e13.seenBy", { name: str(d.staff.find((s) => same(s["user_id"], n["seen_by"]))?.["name"]).split(" ")[0] || t("e13.staff") })}
                  </Chip>
                ) : canSee ? (
                  <Btn
                    small
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      seeNote(port, n, nowOf(port), t)
                        .then(() => (say(t("e13.seenSaid")), load()))
                        .catch((e: unknown) => setProblem(errText(e)))
                        .finally(() => setBusy(false));
                    }}
                  >
                    {t("e13.seen")}
                  </Btn>
                ) : null}
              </div>
              <p className="tiny">{fromGuardian ? t("e13.fromGuardian") : t("e13.fromStudent")}</p>
            </div>
          );
        })
      )}
      <p className="tiny">{t("e13.noReason")}</p>
    </Card>
  ) : null;

  return (
    <Page title={title} picker={picker} actions={tabs}>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
      {notesCard === null ? (
        body
      ) : (
        <div className="s-cols">
          {body}
          {notesCard}
        </div>
      )}
    </Page>
  );
}
