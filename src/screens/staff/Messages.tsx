/**
 * E16 Messages, the staff side of S19, and E10 Announcements (teachers, instructors, the office, the head, the owner;
 * comps P3 E16 +1024 and E10 +1024, `designs/plan-92/build/p3.mjs:142–150`). Messages: the conversations of the
 * person's courses (the office's and the head's: all), a thread, a reply; a student under 18's thread copies their
 * guardian, and that can't be removed (D17); never student to student. A new message to a student of one's classes.
 * Announcements: to a class or a course (a year, or everyone, is the office's and the head's), the students and the
 * guardians of those under 18 counted; the ones sent. Map: `workplan/92-t15b/7-talk.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { Page } from "../../staff/Frame.tsx";
import { fmtDay, fmtTime } from "../../staff/format.ts";
import { Avatar, Btn, Card, Chip, Dialog, Failed, Field, Loading, Mono, Note, Tabs } from "../../staff/parts.tsx";
import type { Row, StaffMe, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";
import { ALL, CoursePick, inCourse } from "./CoursePick.tsx";
import { classLabel, classStudents, errText, myClasses, myCourses, nameOf, nowOf, rowsIf, same, str, teaches, type Reach } from "./teach.ts";

export interface TalkData extends Reach {
  people: Row[];
  members: Row[];
  enrolments: Row[];
  links: Row[];
  years: Row[];
  conversations: Row[];
  messages: Row[];
  announcements: Row[];
}

export async function loadTalk(port: StaffPort): Promise<TalkData> {
  const refs = ["staff", "course_staff", "class_staff", "courses", "classes", "people", "class_members", "enrolments", "guardian_links", "year_levels", "conversations", "conversation_messages", "announcements"] as const;
  const [staff, courseStaff, classStaff, courses, classes, people, members, enrolments, links, years, conversations, messages, announcements] = await Promise.all(refs.map((r) => rowsIf(port, r)));
  return { staff: staff!, courseStaff: courseStaff!, classStaff: classStaff!, courses: courses!, classes: classes!, people: people!, members: members!, enrolments: enrolments!, links: links!, years: years!, conversations: conversations!, messages: messages!, announcements: announcements! };
}

const newest = (a: string, b: string) => b.localeCompare(a);

/** A conversation's messages, oldest first. */
export const threadOf = (d: TalkData, conversationId: unknown) => d.messages.filter((m) => same(m["conversation_id"], conversationId)).sort((a, b) => str(a["created_at"]).localeCompare(str(b["created_at"])));

/** The conversations this person answers: their courses' (a teacher, an instructor), or every one; latest first. */
export function inboxOf(d: TalkData, me: StaffMe): Row[] {
  const mine = teaches(me) ? new Set(myCourses(d, me).map((c) => str(c["id"]))) : null;
  const last = (c: Row) => str(threadOf(d, c["id"]).at(-1)?.["created_at"] ?? c["created_at"]);
  return d.conversations.filter((c) => mine === null || mine.has(str(c["course_id"]))).sort((a, b) => newest(last(a), last(b)));
}

/**
 * The active guardians of a student (who get a copy of a minor's thread): named from the link, since a teacher reads
 * their students' links and never a guardian's own row (LA47, T19b A4).
 */
export function guardiansOf(d: TalkData, personId: unknown): Row[] {
  return d.links
    .filter((l) => same(l["student_id"], personId) && l["state"] === "active")
    .map((l) => ({ id: l["guardian_id"], name: l["guardian_name"] ?? d.people.find((p) => same(p["id"], l["guardian_id"]))?.["name"] ?? null }));
}

/** Reply as the school: the message is the staff member's; an empty one is refused. */
export async function reply(port: StaffPort, conversation: Row, text: string, t: T): Promise<Row> {
  const body = text.trim();
  if (body === "") throw new Error(t("e16.needText"));
  if (conversation["state"] === "closed") await port.update("conversations", conversation["id"], { state: "open" });
  return port.create("conversation_messages", { conversation_id: conversation["id"], from: "staff", staff_author: port.me().id, body: body.slice(0, 20000) });
}

/** The students this person may start a conversation with: those of their own classes (the office's: everyone's). */
export function writableStudents(d: TalkData, me: StaffMe, today: string): { person: Row; courseId: unknown }[] {
  const seen = new Set<string>();
  return myClasses(d, me).flatMap((c) =>
    classStudents(c["id"], d.members, d.people, today)
      .filter((p) => !seen.has(str(p["id"])) && (seen.add(str(p["id"])), true))
      .map((person) => ({ person, courseId: c["course_id"] })),
  );
}

/** Start a conversation with a student about a course: a minor's always copies their guardian (D17). */
export async function startConversation(port: StaffPort, d: TalkData, personId: unknown, courseId: unknown, subject: string, text: string, t: T): Promise<Row> {
  const person = d.people.find((p) => same(p["id"], personId));
  if (person === undefined) throw new Error(t("e16.pickStudent"));
  if (subject.trim() === "") throw new Error(t("e16.needSubject"));
  if (text.trim() === "") throw new Error(t("e16.needText"));
  const conversation = await port.create("conversations", { person_id: personId, course_id: courseId ?? null, subject: subject.trim().slice(0, 140), copies_guardian: person["minor"] === true, state: "open" });
  await reply(port, conversation, text, t);
  return conversation;
}

// ── E10 announcements ──────────────────────────────────────────────────────

export type Audience = { audience: "class"; id: string } | { audience: "course"; id: string } | { audience: "year"; id: string } | { audience: "everyone" };
export const audienceKey = (a: Audience) => (a.audience === "everyone" ? "everyone" : `${a.audience}:${a.id}`);
export function parseAudience(key: string): Audience | null {
  if (key === "everyone") return { audience: "everyone" };
  const [kind, id] = key.split(":");
  return (kind === "class" || kind === "course" || kind === "year") && id !== undefined && id !== "" ? { audience: kind, id } : null;
}

/** Whom this person may announce to: their classes and courses; the office and the head also a year, or everyone. */
export function audiencesFor(d: TalkData, me: StaffMe, t: T): { key: string; label: string }[] {
  const classes = myClasses(d, me).map((c) => ({ key: `class:${str(c["id"])}`, label: classLabel(c, d.courses) }));
  const classCourses = new Set(myClasses(d, me).map((c) => str(c["course_id"])));
  const courses = myCourses(d, me)
    .filter((c) => !classCourses.has(str(c["id"])) && c["state"] !== "retired")
    .map((c) => ({ key: `course:${str(c["id"])}`, label: str(c["title"]) }));
  if (teaches(me)) return [...classes, ...courses];
  const years = d.years.map((y) => ({ key: `year:${str(y["id"])}`, label: t("e10.year", { name: str(y["name"]) }) }));
  return [...classes, ...courses, ...years, { key: "everyone", label: t("e10.everyone") }];
}

/** The students an announcement reaches, and the active guardians of those under 18 (who get a copy). */
export function recipientsOf(d: TalkData, a: Audience, today: string): { students: Row[]; guardians: Row[] } {
  let ids: Set<string>;
  const live = (e: Row) => e["state"] !== "ended";
  if (a.audience === "class") ids = new Set(classStudents(a.id, d.members, d.people, today).map((p) => str(p["id"])));
  else if (a.audience === "course") ids = new Set(d.enrolments.filter((e) => same(e["course_id"], a.id) && live(e)).map((e) => str(e["person_id"])));
  else if (a.audience === "year") {
    const classes = d.classes.filter((c) => same(c["year_level_id"], a.id));
    ids = new Set(classes.flatMap((c) => classStudents(c["id"], d.members, d.people, today)).map((p) => str(p["id"])));
  } else ids = new Set(d.enrolments.filter(live).map((e) => str(e["person_id"])));
  const students = d.people.filter((p) => ids.has(str(p["id"])));
  const guardians = new Map(students.filter((p) => p["minor"] === true).flatMap((p) => guardiansOf(d, p["id"]).map((g) => [str(g["id"]), g] as const)));
  return { students, guardians: [...guardians.values()] };
}

/** The title an announcement keeps: its first line, cut at a word (the comp asks only for the message). */
export function titleOf(text: string): string {
  const first = text.trim().split(/\n/)[0]!.trim();
  if (first.length <= 80) return first.replace(/[.!?]+$/, "");
  const cut = first.slice(0, 80);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 40))}…`;
}

/** Send an announcement: the row, named to the sender, at `now`. Its e-mail is the school's mail (LA19, T17). */
export async function announce(port: StaffPort, d: TalkData, key: string, text: string, now: string, t: T): Promise<Row> {
  const a = parseAudience(key);
  if (a === null || !audiencesFor(d, port.me(), t).some((x) => x.key === key)) throw new Error(t("e10.pickAudience"));
  const body = text.trim();
  if (body === "") throw new Error(t("e16.needText"));
  // The rows' own keys, not the picker's text.
  const cls = a.audience === "class" ? d.classes.find((c) => same(c["id"], a.id)) : undefined;
  const course = a.audience === "course" ? d.courses.find((c) => same(c["id"], a.id)) : undefined;
  const year = a.audience === "year" ? d.years.find((y) => same(y["id"], a.id)) : undefined;
  return port.create("announcements", {
    audience: a.audience,
    course_id: course?.["id"] ?? cls?.["course_id"] ?? null,
    class_id: cls?.["id"] ?? null,
    year_level_id: year?.["id"] ?? null,
    title: titleOf(body).slice(0, 140),
    body: body.slice(0, 20000),
    sent_at: now,
    sent_by: port.me().id,
  });
}

/** The announcements this person sees as sent: their own courses' and classes' (or all), newest first. */
export function sentOf(d: TalkData, me: StaffMe): Row[] {
  const courses = new Set(myCourses(d, me).map((c) => str(c["id"])));
  const classes = new Set(myClasses(d, me).map((c) => str(c["id"])));
  return d.announcements
    .filter((a) => !teaches(me) || classes.has(str(a["class_id"])) || courses.has(str(a["course_id"])))
    .sort((a, b) => newest(str(a["sent_at"] ?? a["created_at"]), str(b["sent_at"] ?? b["created_at"])));
}

/** "1 student", "12 students", "1 guardian". */
export const countWords = (n: number, what: "student" | "guardian", t: T) => t(`e10.${what}${n === 1 ? "One" : "Many"}` as never, { n });

type Tab = "messages" | "announcements";

export default function Messages({ port, preload, tab: startTab = "messages", open: startOpen = null, compose = false }: ScreenProps & { preload?: TalkData; tab?: Tab; open?: string | null; compose?: boolean }) {
  const { t } = useI18n();
  const [d, setD] = useState<TalkData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(startTab);
  const [open, setOpen] = useState<string | null>(startOpen);
  const [writing, setWriting] = useState(compose);
  const [course, setCourse] = useState<string>(ALL);
  const me = port.me();
  const load = () => {
    setError(null);
    loadTalk(port)
      .then(setD)
      .catch((e: unknown) => setError(errText(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const canAnnounce = me.can("announcements", "create");
  const tabs = canAnnounce ? <Tabs label={t("e16.tabs")} selected={tab} onSelect={setTab} tabs={[{ key: "messages", label: t("nav.messages") }, { key: "announcements", label: t("e10.title") }]} /> : undefined;
  const title = tab === "announcements" ? t("e10.title") : t("nav.messages");
  if (!me.can("conversation_messages", "create")) return <Page title={title}>{<Note>{t("e16.notYours")}</Note>}</Page>;
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;
  if (tab === "announcements")
    return (
      <Page title={title} actions={tabs}>
        <Announcements port={port} d={d} onSent={load} />
      </Page>
    );

  const today = port.today();
  const inbox = inboxOf(d, me).filter((c) => inCourse(course, c["course_id"]));
  const picker = <CoursePick courses={myCourses(d, me)} value={course} onPick={(k) => (setCourse(k), setOpen(null))} />;
  const conversation = inbox.find((c) => same(c["id"], open)) ?? inbox[0];
  const unnamed = t("e8.aStudent");
  const canStart = me.can("conversations", "create") && writableStudents(d, me, today).length > 0;

  const list = (
    <Card
      title={t("nav.messages")}
      right={
        canStart ? (
          <Btn small kind="quiet" icon="plus" onClick={() => setWriting(true)}>
            {t("e16.new")}
          </Btn>
        ) : undefined
      }
    >
      {inbox.length === 0 ? <p className="tiny">{t("e16.none")}</p> : null}
      <ul className="col" style={{ gap: 6, listStyle: "none", padding: 0, margin: 0 }}>
        {inbox.map((c) => {
          const who = nameOf(d.people, c["person_id"], unnamed, c);
          const last = threadOf(d, c["id"]).at(-1);
          const unread = last !== undefined && last["from"] === "person" && str(last["read_at"]) === "";
          return (
            <li key={str(c["id"])}>
              <button type="button" className="row card pad-s" aria-current={same(c["id"], conversation?.["id"]) ? "true" : undefined} style={{ width: "100%", textAlign: "start", color: "var(--fg)", cursor: "pointer", ...(same(c["id"], conversation?.["id"]) ? { borderColor: "var(--accent)" } : {}) }} onClick={() => setOpen(str(c["id"]))}>
                <Avatar name={who} size={28} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <b>{who}</b>
                  <br />
                  <span className="tiny">{str(last?.["body"] ?? c["subject"]).slice(0, 80)}</span>
                </span>
                {unread ? <Chip tone="t-acc">{t("e16.new1")}</Chip> : c["state"] === "closed" ? <Chip>{t("e16.closed")}</Chip> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="tiny">{t("e16.never")}</p>
    </Card>
  );

  return (
    <Page title={title} picker={picker} actions={tabs}>
      <div className="s-cols l16">
        {list}
        {conversation === undefined ? <Card>{<p className="sub">{t("e16.pick")}</p>}</Card> : <Thread key={str(conversation["id"])} port={port} d={d} conversation={conversation} onSent={load} />}
      </div>
      {writing ? <NewMessage port={port} d={d} onClose={() => setWriting(false)} onDone={(id) => (setOpen(id), load())} /> : null}
    </Page>
  );

}

function Thread({ port, d, conversation, onSent }: { port: StaffPort; d: TalkData; conversation: Row; onSent: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const zone = port.zone();
  const today = port.today();
  const unnamed = t("e8.aStudent");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const person = d.people.find((p) => same(p["id"], conversation["person_id"]));
  const who = nameOf(d.people, conversation["person_id"], unnamed, conversation);
  const minor = person?.["minor"] === true;
  const guardians = guardiansOf(d, conversation["person_id"]);
  const course = d.courses.find((c) => same(c["id"], conversation["course_id"]));
  return (
    <Card title={who} right={minor ? <Chip>{t("e12.minor")}</Chip> : undefined}>
      <p className="tiny">
        {str(conversation["subject"])}
        {course !== undefined ? ` · ${str(course["title"])}` : ""}
      </p>
      {conversation["copies_guardian"] === true ? (
        <Note icon="lock">
          {guardians.length > 0 ? t("e16.copyTo", { names: guardians.map((g) => str(g["name"])).join(", ") }) : t("e16.copyOffice")} {minor ? <b>{t("e16.cantRemove")}</b> : null}
        </Note>
      ) : null}
      <div className="col" style={{ gap: 10 }}>
        {threadOf(d, conversation["id"]).map((m) => {
          const staffSide = m["from"] === "staff";
          const author = staffSide ? str(d.staff.find((s) => same(s["user_id"], m["staff_author"]))?.["name"]) : "";
          return (
            <div key={str(m["id"])} className="card pad-s" style={{ alignSelf: staffSide ? "flex-end" : "flex-start", maxWidth: "75%", background: staffSide ? "color-mix(in srgb, var(--accent) 10%, var(--surface))" : "var(--surface-2)" }}>
              <p style={{ whiteSpace: "pre-wrap" }}>{str(m["body"])}</p>
              <span className="tiny">
                {author !== "" ? `${author} · ` : ""}
                <Mono>{str(m["created_at"]).slice(0, 10) === today ? fmtTime(str(m["created_at"]), zone) : `${fmtDay(str(m["created_at"]), zone)}, ${fmtTime(str(m["created_at"]), zone)}`}</Mono>
              </span>
            </div>
          );
        })}
      </div>
      <Field id={`${id}-r`} label={t("e16.reply")}>
        <textarea id={`${id}-r`} className="in" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Btn
          kind="primary"
          icon="send"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setProblem(null);
            reply(port, conversation, text, t)
              .then(() => {
                say(t("e16.sent", { name: who }));
                setText("");
                onSent();
              })
              .catch((e: unknown) => setProblem(errText(e)))
              .finally(() => setBusy(false));
          }}
        >
          {t("e9.send")}
        </Btn>
      </div>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Card>
  );
}

function NewMessage({ port, d, onClose, onDone }: { port: StaffPort; d: TalkData; onClose: () => void; onDone: (id: string) => void }) {
  const { t } = useI18n();
  const id = useId();
  const options = writableStudents(d, port.me(), port.today());
  const [who, setWho] = useState(str(options[0]?.person["id"]));
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const picked = options.find((o) => same(o.person["id"], who));
  return (
    <Dialog
      title={t("e16.new")}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn
            kind="primary"
            icon="send"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setProblem(null);
              startConversation(port, d, who, picked?.courseId, subject, text, t)
                .then((c) => {
                  say(t("e16.sent", { name: str(picked?.person["name"]) }));
                  onDone(str(c["id"]));
                  onClose();
                })
                .catch((e: unknown) => setProblem(errText(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("e9.send")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-p`} label={t("e6.student")}>
        <select id={`${id}-p`} className="in" value={who} onChange={(e) => setWho(e.target.value)}>
          {options.map((o) => (
            <option key={str(o.person["id"])} value={str(o.person["id"])}>
              {str(o.person["name"])}
            </option>
          ))}
        </select>
      </Field>
      {picked?.person["minor"] === true ? <Note icon="lock">{t("e16.minorCopy")}</Note> : null}
      <Field id={`${id}-s`} label={t("e16.subject")}>
        <input id={`${id}-s`} className="in" maxLength={140} value={subject} onChange={(e) => setSubject(e.target.value)} />
      </Field>
      <Field id={`${id}-t`} label={t("e16.message")}>
        <textarea id={`${id}-t`} className="in" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}

function Announcements({ port, d, onSent }: { port: StaffPort; d: TalkData; onSent: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const me = port.me();
  const zone = port.zone();
  const today = port.today();
  const options = audiencesFor(d, me, t);
  const [to, setTo] = useState(options[0]?.key ?? "");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const a = parseAudience(to);
  const r = a === null ? null : recipientsOf(d, a, today);
  const labelOf = (row: Row) => {
    const key = row["audience"] === "class" ? `class:${str(row["class_id"])}` : row["audience"] === "course" ? `course:${str(row["course_id"])}` : row["audience"] === "year" ? `year:${str(row["year_level_id"])}` : "everyone";
    const known = options.find((o) => o.key === key)?.label;
    if (known !== undefined) return known;
    if (row["audience"] === "class") {
      const c = d.classes.find((x) => same(x["id"], row["class_id"]));
      return c === undefined ? "" : classLabel(c, d.courses);
    }
    return str(d.courses.find((x) => same(x["id"], row["course_id"]))?.["title"]);
  };
  const sent = sentOf(d, me);
  const form = (
    <Card title={t("e10.new")}>
      {options.length === 0 ? (
        <p className="tiny">{t("e10.noAudience")}</p>
      ) : (
        <>
          <Field id={`${id}-to`} label={t("e10.to")}>
            <select id={`${id}-to`} className="in" value={to} onChange={(e) => setTo(e.target.value)}>
              {options.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id={`${id}-tx`} label={t("e16.message")}>
            <textarea id={`${id}-tx`} className="in" value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <Note icon="users-round">{t("e10.guardiansCopy")}</Note>
          {r !== null ? (
            <p className="tiny">
              {t("e10.reaches", { students: countWords(r.students.length, "student", t), guardians: countWords(r.guardians.length, "guardian", t) })}
            </p>
          ) : null}
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn
              kind="primary"
              icon="send"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setProblem(null);
                announce(port, d, to, text, nowOf(port), t)
                  .then(() => {
                    say(t("e10.sentSaid"));
                    setText("");
                    onSent();
                  })
                  .catch((e: unknown) => setProblem(errText(e)))
                  .finally(() => setBusy(false));
              }}
            >
              {t("e9.send")}
            </Btn>
          </div>
          {problem !== null ? (
            <Note tone="t-danger" icon="circle-alert">
              {problem}
            </Note>
          ) : null}
        </>
      )}
    </Card>
  );
  const list = (
    <Card title={t("e10.sent")}>
      {sent.length === 0 ? <p className="tiny">{t("e10.noneSent")}</p> : null}
      {sent.map((row) => {
        const by = str(d.staff.find((s) => same(s["user_id"], row["sent_by"]))?.["name"]);
        const aud = parseAudience(row["audience"] === "class" ? `class:${str(row["class_id"])}` : row["audience"] === "course" ? `course:${str(row["course_id"])}` : row["audience"] === "year" ? `year:${str(row["year_level_id"])}` : "everyone");
        const rr = aud === null ? null : recipientsOf(d, aud, today);
        const at = str(row["sent_at"] ?? row["created_at"]);
        return (
          <div key={str(row["id"])} className="row" style={{ alignItems: "flex-start" }}>
            <Avatar name={by || "?"} size={26} />
            <span className="grow">
              <b>{labelOf(row)}</b> · <Mono>{`${fmtDay(at, zone)}, ${fmtTime(at, zone)}`}</Mono>
              <br />
              <span className="tiny">
                {str(row["body"]).slice(0, 60)}
                {str(row["body"]).length > 60 ? "…" : ""}
                {rr !== null ? ` · ${countWords(rr.students.length, "student", t)}, ${countWords(rr.guardians.length, "guardian", t)}` : ""}
              </span>
            </span>
          </div>
        );
      })}
    </Card>
  );
  return (
    <div className="s-cols">
      {form}
      {list}
    </div>
  );
}
