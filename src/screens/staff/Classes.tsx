/**
 * E6 Classes (teachers, the office, the head, the owner; comp P3 E6 and the move sheet E6s,
 * `designs/plan-92/build/p3.mjs:105–112`). One class at a time from the context picker: its days, dates, teachers and
 * room; the roster with extensions and extra time; extension requests; the waiting list; extra time; rooms; the class's
 * recordings (T18's panel). A class place and a waiting-list offer are gate sources (D43): only the office and the head
 * move a student or offer a place (DT15b-1). The Students tab (E11) and a student's record (E12) open here too.
 * Map: `workplan/92-t15b/2-classes.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { Page, Picker } from "../../staff/Frame.tsx";
import { fmtDay, fmtTime } from "../../staff/format.ts";
import { Avatar, Btn, Card, Chip, Dialog, Failed, Field, Loading, Mono, Note, Sheet, Table, Tabs } from "../../staff/parts.tsx";
import type { Row, StaffMe, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";
import { ClassRecordings, loadRecordings, type RecData } from "./Recordings.tsx";
import { People, loadPeople, type PeopleData } from "./People.tsx";
import { byName, classLabel, classStudents, errText, myClasses, nowOf, num, rowsIf, same, str, type Reach } from "./teach.ts";

export interface ClassesData extends Reach {
  members: Row[];
  people: Row[];
  slots: Row[];
  sessions: Row[];
  waiting: Row[];
  extensions: Row[];
  assignments: Row[];
  rooms: Row[];
}

export async function loadClasses(port: StaffPort): Promise<ClassesData> {
  const refs = ["staff", "course_staff", "class_staff", "courses", "classes", "class_members", "people", "timetable_slots", "sessions", "waiting_list", "extensions", "assignments", "rooms"] as const;
  const [staff, courseStaff, classStaff, courses, classes, members, people, slots, sessions, waiting, extensions, assignments, rooms] = await Promise.all(refs.map((r) => rowsIf(port, r)));
  return { staff: staff!, courseStaff: courseStaff!, classStaff: classStaff!, courses: courses!, classes: classes!, members: members!, people: people!, slots: slots!, sessions: sessions!, waiting: waiting!, extensions: extensions!, assignments: assignments!, rooms: rooms! };
}

const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export interface ClassFacts {
  cls: Row;
  course: Row | undefined;
  label: string;
  students: Row[];
  /** "Tue and Thu" and "19:00–20:30" when every slot keeps the same hours. */
  days: string[];
  hours: string | null;
  first: string | null;
  last: string | null;
  teachers: string[];
  assistants: string[];
  /** The room, or "online" with the meeting link. */
  room: string | null;
  link: string | null;
  places: number | null;
}

export function factsOf(d: ClassesData, classId: unknown, today: string): ClassFacts | null {
  const cls = d.classes.find((c) => same(c["id"], classId));
  if (cls === undefined) return null;
  const course = d.courses.find((c) => same(c["id"], cls["course_id"]));
  const slots = d.slots.filter((s) => same(s["class_id"], cls["id"])).sort((a, b) => WEEK.indexOf(str(a["weekday"]) as never) - WEEK.indexOf(str(b["weekday"]) as never));
  const hours = [...new Set(slots.map((s) => `${str(s["starts"])}–${str(s["ends"])}`))];
  const starts = d.sessions.filter((s) => same(s["class_id"], cls["id"]) && s["state"] !== "cancelled").map((s) => str(s["starts_at"])).sort();
  const listed = (role: string) =>
    d.classStaff
      .filter((x) => same(x["class_id"], cls["id"]) && x["role"] === role)
      .map((x) => str(d.staff.find((s) => same(s["id"], x["staff_id"]))?.["name"]))
      .filter((n) => n !== "");
  return {
    cls,
    course,
    label: classLabel(cls, d.courses),
    students: classStudents(cls["id"], d.members, d.people, today),
    days: [...new Set(slots.map((s) => str(s["weekday"])))],
    hours: hours.length === 1 ? hours[0]! : null,
    first: starts[0] ?? null,
    last: starts[starts.length - 1] ?? null,
    teachers: listed("teacher"),
    assistants: listed("assistant"),
    room: str(cls["room"]) || null,
    link: str(cls["meeting_link"]) || null,
    places: num(cls["places"]) ?? num(course?.["places"]),
  };
}

/** The extensions of a class's students on its course's work: granted ones by person, and the requests waiting. */
export function extensionsOf(d: ClassesData, f: ClassFacts) {
  const work = new Set(d.assignments.filter((a) => same(a["course_id"], f.cls["course_id"])).map((a) => str(a["id"])));
  const ids = new Set(f.students.map((p) => str(p["id"])));
  const mine = d.extensions.filter((e) => work.has(str(e["assignment_id"])) && ids.has(str(e["person_id"])));
  return { granted: mine.filter((e) => e["state"] === "granted"), asked: mine.filter((e) => e["state"] === "asked") };
}

/** The waiting list for the class (or its course, when a place names no class), in the order people joined it. */
export function waitingOf(d: ClassesData, f: ClassFacts): Row[] {
  return d.waiting
    .filter((w) => (w["state"] === "waiting" || w["state"] === "offered") && same(w["course_id"], f.cls["course_id"]) && (w["class_id"] === null || w["class_id"] === undefined || same(w["class_id"], f.cls["id"])))
    .sort((a, b) => str(a["created_at"]).localeCompare(str(b["created_at"])) || str(a["id"]).localeCompare(str(b["id"]), "en", { numeric: true }));
}

/** May this person move a student or offer a place (D43: the office, the head, the owner)? */
export const mayPlace = (me: StaffMe) => me.can("class_members", "create") && me.can("enrolments", "update");

/** The other running classes of the same course: where a student may move (work and grades are the course's). */
export const moveTargets = (d: ClassesData, f: ClassFacts): Row[] => d.classes.filter((c) => !same(c["id"], f.cls["id"]) && same(c["course_id"], f.cls["course_id"]) && c["state"] !== "ended").sort(byName);

/**
 * Move a student (E6s; the office or the head): their place in the class ends today and one in the other class starts
 * today, with the same extra time; their enrolment names the new class. Work and grades are the course's, so they stay;
 * past attendance stays with the sessions held.
 */
export async function moveStudent(port: StaffPort, d: ClassesData, personId: unknown, fromClassId: unknown, toClassId: unknown, today: string, t: T): Promise<void> {
  if (!mayPlace(port.me())) throw new Error(t("e6.mayNotMove"));
  const from = d.classes.find((c) => same(c["id"], fromClassId));
  const to = d.classes.find((c) => same(c["id"], toClassId));
  if (from === undefined || to === undefined || same(from["id"], to["id"])) throw new Error(t("e6.pickClass"));
  if (!same(from["course_id"], to["course_id"])) throw new Error(t("e6.sameCourse"));
  const place = d.members.find((m) => same(m["class_id"], from["id"]) && same(m["person_id"], personId) && (m["left_on"] === null || m["left_on"] === undefined));
  if (place === undefined) throw new Error(t("e6.notInClass"));
  const before = d.members.find((m) => same(m["class_id"], to["id"]) && same(m["person_id"], personId));
  await port.update("class_members", place["id"], { left_on: today });
  if (before === undefined) await port.create("class_members", { class_id: to["id"], person_id: personId, joined_on: today, extra_time: place["extra_time"] ?? null });
  else await port.update("class_members", before["id"], { left_on: null, joined_on: today, extra_time: place["extra_time"] ?? null });
  const enrolments = await port.rows("enrolments");
  const held = enrolments.find((e) => same(e["person_id"], personId) && same(e["course_id"], from["course_id"]) && same(e["class_id"], from["id"]));
  if (held !== undefined) await port.update("enrolments", held["id"], { class_id: to["id"] });
}

/** How long an offered place is held (no setting yet; the customer's S5 shows the end). */
export const OFFER_HOURS = 48;

/** Offer the next place (the office or the head): the person has `OFFER_HOURS` to take it on their side (S5). */
export async function offerPlace(port: StaffPort, row: Row, now: string, t: T): Promise<Row> {
  if (!port.me().can("waiting_list", "update")) throw new Error(t("e6.mayNotOffer"));
  if (row["state"] !== "waiting") throw new Error(t("e6.alreadyOffered"));
  const ends = new Date(new Date(now).getTime() + OFFER_HOURS * 3600_000).toISOString();
  return port.update("waiting_list", row["id"], { state: "offered", offered_at: now, offer_ends_at: ends });
}

/** Grant or refuse an extension a student asked for; the decision names who made it. */
export async function decideExtension(port: StaffPort, row: Row, grant: boolean, t: T): Promise<Row> {
  if (row["state"] !== "asked") throw new Error(t("e6.decided"));
  return port.update("extensions", row["id"], { state: grant ? "granted" : "refused", decided_by: port.me().id });
}

/** A whole percent from 0 to 200; "" or 0 clears it. */
export function parseExtra(text: string): { ok: true; value: number | null } | { ok: false } {
  const s = text.trim().replace(/%$/, "").trim();
  if (s === "" || s === "0") return { ok: true, value: null };
  if (!/^\d{1,3}$/.test(s)) return { ok: false };
  const v = Number(s);
  return v >= 1 && v <= 200 ? { ok: true, value: v } : { ok: false };
}

/** Set a student's extra time on timed work in this class (LA4 reads it at a quiz's start). */
export async function setExtraTime(port: StaffPort, d: ClassesData, classId: unknown, personId: unknown, text: string, t: T): Promise<Row> {
  const parsed = parseExtra(text);
  if (!parsed.ok) throw new Error(t("e6.badExtra"));
  const place = d.members.find((m) => same(m["class_id"], classId) && same(m["person_id"], personId) && (m["left_on"] === null || m["left_on"] === undefined));
  if (place === undefined) throw new Error(t("e6.notInClass"));
  return port.update("class_members", place["id"], { extra_time: parsed.value });
}

export async function setRoomOpen(port: StaffPort, room: Row, open: boolean): Promise<Row> {
  return port.update("rooms", room["id"], { open });
}

/** "Tue and Thu", "Mon, Wed and Fri", in the language's own weekday names. */
export function daysWords(days: readonly string[], t: T): string {
  const names = days.map((d) => t(`e6.day.${d}` as never));
  return names.length <= 1 ? (names[0] ?? "") : t("e6.and", { a: names.slice(0, -1).join(", "), b: names[names.length - 1]! });
}

type Tab = "class" | "students";

export interface ClassesPreload {
  classes: ClassesData;
  people: PeopleData;
  recordings: RecData | null;
}

/** Everything E6 reads, at once (the gallery and the tests draw it straight away). */
export async function loadAll(port: StaffPort): Promise<ClassesPreload> {
  const [classes, people, recordings] = await Promise.all([loadClasses(port), loadPeople(port), port.me().can("recordings", "read") ? loadRecordings(port) : Promise.resolve(null)]);
  return { classes, people, recordings };
}

export default function Classes({ port, preload, classId: startClass = null, tab: startTab = "class", move: startMove = null, record = null }: ScreenProps & { preload?: ClassesPreload; classId?: string | null; tab?: Tab; move?: string | null; record?: string | null }) {
  const { t } = useI18n();
  const [d, setD] = useState<ClassesData | null>(preload?.classes ?? null);
  const [rec, setRec] = useState<RecData | null>(preload?.recordings ?? null);
  const [ppl, setPpl] = useState<PeopleData | null>(preload?.people ?? null);
  const [error, setError] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(startClass);
  const [tab, setTab] = useState<Tab>(startTab);
  const [moving, setMoving] = useState<string | null>(startMove);
  const [extra, setExtra] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const me = port.me();

  const load = () => {
    setError(null);
    loadAll(port)
      .then((x) => {
        setD(x.classes);
        setRec(x.recordings);
        setPpl(x.people);
      })
      .catch((e: unknown) => setError(errText(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("staffnav.classes");
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;
  const today = port.today();
  const zone = port.zone();
  const classes = myClasses(d, me);
  const f = factsOf(d, classId ?? classes[0]?.["id"], today);
  if (f === null) return <Page title={title}>{<Note>{t("e6.noClasses")}</Note>}</Page>;
  const picker = <Picker label={t("e6.class")} value={str(f.cls["id"])} options={classes.map((c) => ({ key: str(c["id"]), label: classLabel(c, d.courses) }))} onPick={(k) => (setClassId(k), setProblem(null))} />;
  const tabs = <Tabs label={t("e6.tabs")} selected={tab} onSelect={setTab} tabs={[{ key: "class", label: t("e6.tabClass") }, { key: "students", label: t("e11.title") }]} />;
  const run = (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setProblem(null);
    work()
      .then(() => {
        say(done);
        load();
      })
      .catch((e: unknown) => setProblem(errText(e)))
      .finally(() => setBusy(false));
  };

  if (tab === "students")
    return (
      <Page title={title} sub={f.label} picker={picker} actions={tabs}>
        {ppl === null ? <Loading /> : <People port={port} d={ppl} classId={f.cls["id"]} record={record} />}
      </Page>
    );

  const ext = extensionsOf(d, f);
  const waiting = waitingOf(d, f);
  const place = mayPlace(me);
  const canExtra = me.can("class_members", "update");
  const canExt = me.can("extensions", "update");
  const canRoom = me.can("rooms", "update");
  const workTitle = (id: unknown) => str(d.assignments.find((a) => same(a["id"], id))?.["title"]);
  const extOf = (p: Row) => ext.granted.find((e) => same(e["person_id"], p["id"]));
  const extraOf = (p: Row) => num(d.members.find((m) => same(m["class_id"], f.cls["id"]) && same(m["person_id"], p["id"]) && (m["left_on"] === null || m["left_on"] === undefined))?.["extra_time"]);
  const full = f.places !== null && f.students.length >= f.places;
  const studyRooms = d.rooms.filter((r) => same(r["class_id"], f.cls["id"]));

  const line = [
    f.days.length > 0 ? (
      <span key="w">
        {daysWords(f.days, t)}
        {f.hours !== null ? (
          <>
            {" "}
            <Mono>{f.hours}</Mono>
          </>
        ) : null}
      </span>
    ) : null,
    f.first !== null && f.last !== null ? (
      <Mono key="d">{`${fmtDay(f.first, zone)} – ${fmtDay(f.last, zone)}`}</Mono>
    ) : null,
    f.teachers.length > 0 ? <span key="t">{f.teachers.join(", ")}</span> : null,
    f.assistants.length > 0 ? <span key="a">{t("e6.assistant", { names: f.assistants.join(", ") })}</span> : null,
    <span key="r">{f.room ?? (f.link !== null ? t("e6.online") : t("e6.noRoom"))}</span>,
  ].filter((x) => x !== null);

  const main = (
    <div className="col" style={{ gap: 16 }}>
      <Card title={f.label} right={<Chip>{t(f.students.length === 1 ? "e6.studentsOne" : "e6.studentsMany", { n: f.students.length })}</Chip>}>
        <p className="tiny">
          {line.map((x, i) => (
            <span key={i}>
              {i > 0 ? " · " : ""}
              {x}
            </span>
          ))}
        </p>
        {f.students.length === 0 ? (
          <p className="sub">{t("e6.noStudents")}</p>
        ) : (
          <Table
            label={t("e6.roster")}
            cols={[t("e6.student"), <span className="vh">{t("e6.notes")}</span>, <span className="vh">{t("e6.actions")}</span>]}
            rowKey={(i) => str(f.students[i]!["id"])}
            rows={f.students.map((p) => {
              const e = extOf(p);
              const x = extraOf(p);
              return [
                <span className="row" style={{ gap: 8 }}>
                  <Avatar name={str(p["name"])} size={24} />
                  {str(p["name"])}
                </span>,
                <span className="row wrap" style={{ gap: 6 }}>
                  {e !== undefined ? <Chip tone="t-acc">{t("e6.extensionTo", { day: fmtDay(str(e["until"]), zone) })}</Chip> : null}
                  {x !== null ? <Chip tone="t-acc">{`+${x}%`}</Chip> : null}
                </span>,
                place ? (
                  <Btn small kind="quiet" onClick={() => setMoving(str(p["id"]))} aria-label={t("e6.moveWho", { name: str(p["name"]) })}>
                    {t("e6.move")}
                  </Btn>
                ) : null,
              ];
            })}
          />
        )}
        {!place ? <p className="tiny">{t("e6.officeMoves")}</p> : null}
      </Card>
      {rec !== null && f.cls["recorded"] === true ? <ClassRecordings port={port} d={rec} classId={f.cls["id"]} onChanged={load} /> : null}
    </div>
  );

  const side = (
    <div className="col" style={{ gap: 16 }}>
      {ext.asked.length > 0 ? (
        <Card title={t("e6.requests")} right={<Chip tone="t-warn">{String(ext.asked.length)}</Chip>}>
          {ext.asked.map((e) => {
            const who = str(d.people.find((p) => same(p["id"], e["person_id"]))?.["name"]);
            return (
              <div key={str(e["id"])} className="row wrap">
                <Avatar name={who} size={24} />
                <span className="grow">
                  <b>{who}</b> · {workTitle(e["assignment_id"])} · {t("e6.toDay")} <Mono>{fmtDay(str(e["until"]), zone)}</Mono>
                </span>
                {canExt ? (
                  <>
                    <Btn small kind="primary" disabled={busy} onClick={() => run(() => decideExtension(port, e, true, t), t("e6.granted", { name: who }))}>
                      {t("e6.grant")}
                    </Btn>
                    <Btn small kind="quiet" disabled={busy} onClick={() => run(() => decideExtension(port, e, false, t), t("e6.refused", { name: who }))}>
                      {t("e6.refuse")}
                    </Btn>
                  </>
                ) : null}
              </div>
            );
          })}
        </Card>
      ) : null}
      <Card title={t("e6.waiting")} right={f.places !== null ? <Chip tone={full ? "t-warn" : "t-n"}>{t(full ? "e6.full" : "e6.placesOf", { n: f.students.length, of: f.places })}</Chip> : undefined}>
        {waiting.length === 0 ? (
          <p className="tiny">{t("e6.nobodyWaiting")}</p>
        ) : (
          <ol className="col" style={{ gap: 8, listStyle: "none", padding: 0, margin: 0 }}>
            {waiting.map((w, i) => {
              const who = str(d.people.find((p) => same(p["id"], w["person_id"]))?.["name"]);
              return (
                <li key={str(w["id"])} className="row">
                  <span className="m tiny">{i + 1}</span>
                  <Avatar name={who} size={24} />
                  <span className="grow">{who}</span>
                  {w["state"] === "offered" ? (
                    <Chip tone="t-warn">{t("e6.offeredUntil", { day: fmtDay(str(w["offer_ends_at"]), zone), time: fmtTime(str(w["offer_ends_at"]), zone) })}</Chip>
                  ) : i === 0 && place ? (
                    <Btn small kind="primary" disabled={busy} onClick={() => run(() => offerPlace(port, w, nowOf(port), t), t("e6.offered", { name: who }))}>
                      {t("e6.offer")}
                    </Btn>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
        {waiting.length > 0 && !place ? <p className="tiny">{t("e6.officeOffers")}</p> : null}
      </Card>
      <Card
        title={t("e6.extraTime")}
        right={
          canExtra && f.students.length > 0 ? (
            <Btn small kind="quiet" icon="plus" onClick={() => setExtra(true)}>
              {t("e6.setExtra")}
            </Btn>
          ) : undefined
        }
      >
        {f.students.filter((p) => extraOf(p) !== null).length === 0 ? (
          <p className="tiny">{t("e6.noExtra")}</p>
        ) : (
          f.students
            .filter((p) => extraOf(p) !== null)
            .map((p) => (
              <div key={str(p["id"])} className="row">
                <Avatar name={str(p["name"])} size={24} />
                <span className="grow">
                  {str(p["name"])} · {f.label}
                </span>
                <Chip tone="t-acc">{`+${extraOf(p)}%`}</Chip>
              </div>
            ))
        )}
        <p className="tiny">{t("e6.extraHelp")}</p>
      </Card>
      <Card title={t("e6.rooms")}>
        <p className="tiny">
          {f.room !== null ? f.room : f.link !== null ? (
            <>
              {t("e6.online")} · <Mono>{f.link.replace(/^https:\/\//, "")}</Mono>
            </>
          ) : (
            t("e6.noRoom")
          )}
        </p>
        {studyRooms.map((r) => (
          <div key={str(r["id"])} className="row">
            <span className="grow">{str(r["name"])}</span>
            <Chip tone={r["open"] === true ? "t-pos" : "t-n"}>{r["open"] === true ? t("e6.roomOpen") : t("e6.roomClosed")}</Chip>
            {canRoom ? (
              <Btn small kind="quiet" disabled={busy} onClick={() => run(() => setRoomOpen(port, r, r["open"] !== true), r["open"] === true ? t("e6.roomClosedSaid", { name: str(r["name"]) }) : t("e6.roomOpenSaid", { name: str(r["name"]) }))}>
                {r["open"] === true ? t("e6.closeRoom") : t("e6.openRoom")}
              </Btn>
            ) : null}
          </div>
        ))}
      </Card>
    </div>
  );

  const mover = moving === null ? undefined : f.students.find((p) => same(p["id"], moving));
  return (
    <Page title={title} picker={picker} actions={tabs}>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
      <div className="s-cols">
        {main}
        {side}
      </div>
      {mover !== undefined ? <MoveSheet port={port} d={d} f={f} person={mover} today={today} onClose={() => setMoving(null)} onDone={load} /> : null}
      {extra ? <ExtraDialog port={port} d={d} f={f} onClose={() => setExtra(false)} onDone={load} /> : null}
    </Page>
  );
}

function MoveSheet({ port, d, f, person, today, onClose, onDone }: { port: StaffPort; d: ClassesData; f: ClassFacts; person: Row; today: string; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const targets = moveTargets(d, f);
  const [to, setTo] = useState(str(targets[0]?.["id"]));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const name = str(person["name"]);
  return (
    <Sheet
      title={t("e6.moveTitle", { name })}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn
            kind="primary"
            disabled={busy || targets.length === 0}
            onClick={() => {
              setBusy(true);
              setProblem(null);
              moveStudent(port, d, person["id"], f.cls["id"], to, today, t)
                .then(() => {
                  say(t("e6.moved", { name, to: classLabel(d.classes.find((c) => same(c["id"], to))!, d.courses) }));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) => setProblem(errText(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("e6.move")}
          </Btn>
        </>
      }
    >
      {targets.length === 0 ? (
        <Note>{t("e6.noTargets")}</Note>
      ) : (
        <Field id={`${id}-to`} label={t("e6.toClass")}>
          <select id={`${id}-to`} className="in" value={to} onChange={(e) => setTo(e.target.value)}>
            {targets.map((c) => (
              <option key={str(c["id"])} value={str(c["id"])}>
                {classLabel(c, d.courses)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <p className="sub">{t("e6.moveHelp")}</p>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Sheet>
  );
}

function ExtraDialog({ port, d, f, onClose, onDone }: { port: StaffPort; d: ClassesData; f: ClassFacts; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [who, setWho] = useState(str(f.students[0]?.["id"]));
  const current = (pid: string) => num(d.members.find((m) => same(m["class_id"], f.cls["id"]) && same(m["person_id"], pid) && (m["left_on"] === null || m["left_on"] === undefined))?.["extra_time"]);
  const [pct, setPct] = useState(str(current(who) ?? "25"));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog
      title={t("e6.setExtra")}
      width={440}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn
            kind="primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setProblem(null);
              setExtraTime(port, d, f.cls["id"], who, pct, t)
                .then(() => {
                  say(t("e6.extraSaved"));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) => setProblem(errText(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("staff.save")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-p`} label={t("e6.student")}>
        <select
          id={`${id}-p`}
          className="in"
          value={who}
          onChange={(e) => {
            setWho(e.target.value);
            setPct(str(current(e.target.value) ?? ""));
          }}
        >
          {f.students.map((p) => (
            <option key={str(p["id"])} value={str(p["id"])}>
              {str(p["name"])}
            </option>
          ))}
        </select>
      </Field>
      <Field id={`${id}-x`} label={t("e6.extraPercent")} hint={t("e6.extraHint")}>
        <input id={`${id}-x`} className="in m" inputMode="numeric" style={{ width: 110 }} value={pct} onChange={(e) => setPct(e.target.value)} aria-describedby={`${id}-x-h`} />
      </Field>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}
