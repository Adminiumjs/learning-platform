/**
 * E11 Students and E12 Student record (comps P3 E11, E12 and Leo for Marta E12m, `designs/plan-92/build/p3.mjs:146–157`),
 * opened from Classes (E6's "Students" tab). E11: a class's students by name with their progress, the work that is late
 * and "Falling behind" at 3 or more, never a ranking. E12: one student's enrolments and how each is held, grades,
 * attendance, guardians, year moves, purchases (the office, finance and the head alone), and their data (Adminium's
 * privacy page, the owner's: DT15b-18). Map: `workplan/92-t15b/4-people.md`.
 */
import { useState } from "react";

import { useI18n, type T } from "../../i18n/index.tsx";
import { fmtDate, fmtDay, fmtMoney } from "../../staff/format.ts";
import { Avatar, Btn, Card, Chip, IconBtn, Mono, Note, Table } from "../../staff/parts.tsx";
import type { Row, StaffMe, StaffPort } from "../../staff/port.ts";
import { classLabel, classStudents, myCourses, nowOf, num, rowsIf, same, str, teaches, type Reach } from "./teach.ts";

export interface PeopleData extends Reach {
  people: Row[];
  members: Row[];
  enrolments: Row[];
  assignments: Row[];
  submissions: Row[];
  attempts: Row[];
  extensions: Row[];
  categories: Row[];
  items: Row[];
  grades: Row[];
  attendance: Row[];
  sessions: Row[];
  links: Row[];
  moves: Row[];
  years: Row[];
  purchases: Row[];
  offers: Row[];
}

export async function loadPeople(port: StaffPort): Promise<PeopleData> {
  const refs = [
    "staff", "course_staff", "class_staff", "courses", "classes", "people", "class_members", "enrolments", "assignments", "submissions", "attempts", "extensions",
    "grade_categories", "grade_items", "grades", "attendance", "sessions", "guardian_links", "year_moves", "year_levels", "purchases", "offers",
  ] as const;
  const r = await Promise.all(refs.map((ref) => rowsIf(port, ref)));
  const [staff, courseStaff, classStaff, courses, classes, people, members, enrolments, assignments, submissions, attempts, extensions, categories, items, grades, attendance, sessions, links, moves, years, purchases, offers] = r as Row[][];
  return { staff: staff!, courseStaff: courseStaff!, classStaff: classStaff!, courses: courses!, classes: classes!, people: people!, members: members!, enrolments: enrolments!, assignments: assignments!, submissions: submissions!, attempts: attempts!, extensions: extensions!, categories: categories!, items: items!, grades: grades!, attendance: attendance!, sessions: sessions!, links: links!, moves: moves!, years: years!, purchases: purchases!, offers: offers! };
}

/** "Falling behind" starts at this many late pieces of work (the comp's rule). */
export const BEHIND_AT = 3;

/**
 * The course's work that is late for a person at `now`: open, past its due time (or their granted extension), and not
 * handed in (a submission handed in, returned or graded; a quiz attempt handed in).
 */
export function lateWork(d: PeopleData, courseId: unknown, personId: unknown, now: string): Row[] {
  return d.assignments.filter((a) => {
    if (!same(a["course_id"], courseId)) return false;
    const due = str(a["due_at"]);
    if (due === "" || (str(a["opens_at"]) !== "" && str(a["opens_at"]) > now)) return false;
    const ext = d.extensions.find((e) => same(e["assignment_id"], a["id"]) && same(e["person_id"], personId) && e["state"] === "granted");
    const until = ext !== undefined && str(ext["until"]) > due ? str(ext["until"]) : due;
    if (until >= now) return false;
    if (a["kind"] === "quiz") return !d.attempts.some((x) => same(x["assignment_id"], a["id"]) && same(x["person_id"], personId) && str(x["handed_in_at"]) !== "");
    return !d.submissions.some((s) => same(s["assignment_id"], a["id"]) && same(s["person_id"], personId) && ["handed_in", "returned", "graded"].includes(str(s["state"])));
  });
}

export interface StudentLine {
  person: Row;
  done: number | null;
  of: number | null;
  late: number;
  behind: boolean;
}

/** E11's lines: the class's students by name (never by progress or mark). */
export function studentLines(d: PeopleData, classId: unknown, today: string, now: string): StudentLine[] {
  const cls = d.classes.find((c) => same(c["id"], classId));
  if (cls === undefined) return [];
  return classStudents(cls["id"], d.members, d.people, today).map((person) => {
    const e = d.enrolments.find((x) => same(x["person_id"], person["id"]) && same(x["course_id"], cls["course_id"]) && x["state"] !== "ended");
    const late = lateWork(d, cls["course_id"], person["id"], now).length;
    return { person, done: num(e?.["lessons_done"]), of: num(e?.["lessons_of"]), late, behind: late >= BEHIND_AT };
  });
}

/** How an enrolment is held, in the comp's words ("Paying in parts · 2 of 3 paid"). */
export function heldWords(d: PeopleData, e: Row, t: T): string {
  const way = str(e["way"]);
  const base = t(`e12.way.${way}` as never);
  const purchase = d.purchases.find((p) => same(p["id"], e["purchase_id"]));
  if (way === "parts" && purchase !== undefined) return t("e12.partsPaid", { base, n: num(purchase["parts_paid"]) ?? 0, of: num(purchase["parts"]) ?? 1 });
  if (way === "credit") return t("e12.whileCurrent", { base });
  if (e["state"] === "ended") return t("e12.ended", { base });
  if (num(e["complete"]) === 1 || str(e["completed_at"]) !== "") return t("e12.finished", { base });
  return base;
}

/** A student's grades on one course, by category, in the items' order: "Homework 78 · 85 · 82". */
export function gradesLine(d: PeopleData, courseId: unknown, personId: unknown): { category: string; marks: number[] }[] {
  const items = d.items.filter((i) => same(i["course_id"], courseId)).sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0));
  const cats = d.categories.filter((c) => same(c["course_id"], courseId)).sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0));
  const markOf = (i: Row) => num(d.grades.find((g) => same(g["grade_item_id"], i["id"]) && same(g["person_id"], personId))?.["mark"]);
  const groups = [...cats.map((c) => ({ id: str(c["id"]), category: str(c["name"]) })), { id: "", category: "" }];
  return groups
    .map((g) => ({ category: g.category, marks: items.filter((i) => str(i["category_id"]) === g.id).map(markOf).filter((m): m is number => m !== null) }))
    .filter((g) => g.marks.length > 0);
}

/** A student's attendance on the sessions marked so far. */
export function attendanceOf(d: PeopleData, personId: unknown, courseIds: ReadonlySet<string> | null) {
  const marks = d.attendance.filter((a) => same(a["person_id"], personId) && (courseIds === null || courseIds.has(str(d.classes.find((c) => same(c["id"], a["class_id"]))?.["course_id"]))));
  const came = marks.filter((a) => a["mark"] === "present" || a["mark"] === "late").length;
  return { came, of: marks.length, late: marks.filter((a) => a["mark"] === "late").length, absent: marks.filter((a) => a["mark"] === "absent").length, excused: marks.filter((a) => a["mark"] === "excused").length };
}

/** An address shown to someone who may not read it: "a…@example.com". */
export const maskEmail = (email: string) => (email.includes("@") ? `${email[0]}…@${email.split("@")[1]}` : "");

/** The courses whose rows this person sees on a record: a teacher's own; the office's, the head's and the owner's, all. */
export function recordCourses(d: PeopleData, me: StaffMe): Set<string> | null {
  return teaches(me) ? new Set(myCourses(d, me).map((c) => str(c["id"]))) : null;
}

/** Somebody whose account stayed when they said they are under the school's minimum age, until the school has decided. */
export const saysTooYoung = (person: Row): boolean => person["too_young"] === true && person["state"] !== "blocked";
/** And who later said that they are old enough: two answers, of which the school believes one. */
export const gaveTwoAnswers = (person: Row): boolean => saysTooYoung(person) && person["age_confirmed"] === true;
const ageWords = (person: Row): "e11.twoAnswers" | "e11.tooYoung" => (gaveTwoAnswers(person) ? "e11.twoAnswers" : "e11.tooYoung");

export function People({ port, d, classId, record: startRecord = null }: { port: StaffPort; d: PeopleData; classId: unknown; record?: string | null }) {
  const { t } = useI18n();
  const [record, setRecord] = useState<string | null>(startRecord);
  const today = port.today();
  const now = nowOf(port);
  const person = record === null ? undefined : d.people.find((p) => same(p["id"], record));
  if (person !== undefined) return <Record port={port} d={d} person={person} onBack={() => setRecord(null)} />;
  const lines = studentLines(d, classId, today, now);
  const cls = d.classes.find((c) => same(c["id"], classId));
  return (
    <Card title={cls === undefined ? t("e11.title") : t("e11.of", { cls: classLabel(cls, d.courses), n: lines.length })}>
      {lines.length === 0 ? (
        <p className="sub">{t("e6.noStudents")}</p>
      ) : (
        <Table
          label={t("e11.title")}
          cols={[t("e6.student"), t("e11.progress"), t("e11.late"), <span className="vh">{t("e11.state")}</span>, <span className="vh">{t("e11.open")}</span>]}
          rowKey={(i) => str(lines[i]!.person["id"])}
          rows={lines.map((l) => {
            const name = str(l.person["name"]);
            const pct = l.of !== null && l.of > 0 && l.done !== null ? Math.min(100, Math.round((l.done / l.of) * 100)) : null;
            return [
              <span className="row" style={{ gap: 8 }}>
                <Avatar name={name} size={24} />
                <b>{name}</b>
              </span>,
              pct === null ? (
                <span className="tiny">—</span>
              ) : (
                <span className="row" style={{ gap: 8 }}>
                  <span className="bar" role="img" aria-label={t("e11.lessons", { n: l.done ?? 0, of: l.of ?? 0 })} style={{ width: 120 }}>
                    <span style={{ width: `${pct}%` }} />
                  </span>
                  <span className="tiny m">{`${l.done}/${l.of}`}</span>
                </span>
              ),
              <Mono>{String(l.late)}</Mono>,
              saysTooYoung(l.person) ? (
                <Chip tone="t-danger" icon="circle-alert">
                  {t(ageWords(l.person))}
                </Chip>
              ) : l.behind ? (
                <Chip tone="t-warn" icon="circle-alert">
                  {t("e11.behind")}
                </Chip>
              ) : null,
              <IconBtn icon="chevron-right" kind="quiet" label={t("e11.openRecord", { name })} onClick={() => setRecord(str(l.person["id"]))} />,
            ];
          })}
        />
      )}
      <p className="tiny">{t("e11.rule", { n: BEHIND_AT })}</p>
    </Card>
  );
}

export function Record({ port, d, person, onBack }: { port: StaffPort; d: PeopleData; person: Row; onBack?: () => void }) {
  const { t } = useI18n();
  const me = port.me();
  const zone = port.zone();
  const courses = recordCourses(d, me);
  const name = str(person["name"]);
  const enrolments = d.enrolments.filter((e) => same(e["person_id"], person["id"]) && (courses === null || courses.has(str(e["course_id"]))));
  const courseTitle = (id: unknown) => str(d.courses.find((c) => same(c["id"], id))?.["title"]);
  const since = enrolments.map((e) => str(e["starts_at"])).filter((s) => s !== "").sort()[0] ?? null;
  const email = str(person["email"]);
  const shownEmail = me.can("people", "update") ? email : maskEmail(email);
  const graded = enrolments.map((e) => ({ course: courseTitle(e["course_id"]), lines: gradesLine(d, e["course_id"], person["id"]) })).filter((g) => g.lines.length > 0);
  const att = attendanceOf(d, person["id"], courses);
  const links = d.links.filter((l) => same(l["student_id"], person["id"]) && l["state"] !== "ended");
  const moves = d.moves.filter((m) => same(m["person_id"], person["id"]));
  const yearName = (id: unknown) => str(d.years.find((y) => same(y["id"], id))?.["name"]);
  const seesMoney = me.can("purchases", "read");
  const bought = d.purchases.filter((p) => same(p["learner_id"], person["id"]) || same(p["buyer_id"], person["id"]));
  const minor = person["minor"] === true;

  const left = (
    <div className="col" style={{ gap: 16 }}>
      <Card title={t("e12.enrolments")}>
        {enrolments.length === 0 ? (
          <p className="tiny">{t("e12.noEnrolments")}</p>
        ) : (
          <Table label={t("e12.enrolments")} cols={[t("e12.course"), t("e12.heldThrough")]} rowKey={(i) => str(enrolments[i]!["id"])} rows={enrolments.map((e) => [courseTitle(e["course_id"]), heldWords(d, e, t)])} />
        )}
      </Card>
      <Card title={t("e12.grades")}>
        {graded.length === 0 ? (
          <p className="tiny">{t("e12.noGrades")}</p>
        ) : (
          graded.map((g) => (
            <p key={g.course} className="tiny">
              {g.course}:{" "}
              {g.lines.map((l, i) => (
                <span key={i}>
                  {i > 0 ? " · " : ""}
                  {l.category === "" ? "" : `${l.category} `}
                  <Mono>{l.marks.join(" · ")}</Mono>
                </span>
              ))}
            </p>
          ))
        )}
        <h3 className="h3">{t("e12.attendance")}</h3>
        <p className="tiny">
          {att.of === 0 ? (
            t("e12.noAttendance")
          ) : (
            <>
              <Mono>{String(att.came)}</Mono> {t("e12.of")} <Mono>{String(att.of)}</Mono> {t("e12.sessions")} · {att.late === 0 ? t("e12.noneLate") : t("e12.late", { n: att.late })}
              {att.absent > 0 ? ` · ${t("e12.absent", { n: att.absent })}` : ""}
              {att.excused > 0 ? ` · ${t("e12.excused", { n: att.excused })}` : ""}
            </>
          )}
        </p>
      </Card>
    </div>
  );

  const right = (
    <div className="col" style={{ gap: 16 }}>
      <Card title={t("e12.guardians")}>
        {links.length === 0 ? (
          <p className="tiny">{minor ? t("e12.noGuardianMinor", { name: name.split(" ")[0]! }) : t("e12.noGuardianAdult", { name: name.split(" ")[0]! })}</p>
        ) : (
          links.map((l) => {
            // The link names its guardian (LA47): a teacher reads their student's link, never the guardian's own row.
            const g = str(l["guardian_name"] ?? d.people.find((p) => same(p["id"], l["guardian_id"]))?.["name"]);
            const active = l["state"] === "active";
            return (
              <div key={str(l["id"])} className="row">
                <Avatar name={g} size={26} />
                <span className="grow">
                  <b>{g}</b>
                  {active && str(l["office_confirmed_at"]) !== "" ? (
                    <>
                      {" "}
                      · {t("e12.confirmed")} <Mono>{fmtDay(str(l["office_confirmed_at"]), zone)}</Mono>
                    </>
                  ) : null}
                </span>
                <Chip tone={active ? "t-pos" : "t-warn"}>{active ? t("e12.active") : t("e12.invited")}</Chip>
              </div>
            );
          })
        )}
        {moves.length > 0 ? (
          <>
            <h3 className="h3">{t("e12.moves")}</h3>
            {moves.map((m) => (
              <p key={str(m["id"])} className="tiny">
                <Mono>{str(m["school_year"])}</Mono> {yearName(m["from_year_id"])} → {t(`e12.move.${str(m["kind"])}` as never)}
                {str(m["to_year_id"]) !== "" ? ` ${yearName(m["to_year_id"])}` : ""}
              </p>
            ))}
          </>
        ) : null}
      </Card>
      <Card title={t("e12.purchases")} right={<Chip icon="lock">{t("e12.moneyOnly")}</Chip>}>
        {!seesMoney ? (
          <p className="tiny">{t("e12.moneyLocked")}</p>
        ) : bought.length === 0 ? (
          <p className="tiny">{t("e12.noPurchases")}</p>
        ) : (
          bought.map((p) => (
            <p key={str(p["id"])} className="tiny">
              <Mono>{str(p["ref"])}</Mono> · {str(d.offers.find((o) => same(o["id"], p["offer_id"]))?.["title"])} · <Mono>{fmtMoney(num(p["price"]) ?? 0, str(p["currency"]) || port.currency())}</Mono> · {str(p["state"])}
            </p>
          ))
        )}
      </Card>
      <Card title={t("e12.data")}>
        {me.role === "owner" ? <p className="tiny">{t("e12.dataOwner")}</p> : <p className="tiny">{t("e12.dataOthers")}</p>}
        <p className="tiny">{t("e12.eraseKeeps")}</p>
      </Card>
    </div>
  );

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        {onBack !== undefined ? (
          <Btn small kind="quiet" icon="chevron-left" onClick={onBack}>
            {t("e12.back")}
          </Btn>
        ) : null}
        <h2 className="h2 grow">{name}</h2>
        {minor ? <Chip>{t("e12.minor")}</Chip> : null}
        {saysTooYoung(person) ? (
          <Chip tone="t-danger" icon="circle-alert">
            {t(ageWords(person))}
          </Chip>
        ) : null}
      </div>
      <p className="tiny">
        {since !== null ? t("e12.since", { month: fmtDate(since, zone).replace(/^\d+ /, "") }) : ""}
        {since !== null && shownEmail !== "" ? " · " : ""}
        {shownEmail !== "" ? <Mono>{shownEmail}</Mono> : null}
      </p>
      {courses !== null && enrolments.length === 0 ? <Note>{t("e12.notYours")}</Note> : null}
      <div className="s-cols r14">
        {left}
        {right}
      </div>
    </div>
  );
}
