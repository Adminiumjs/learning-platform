/**
 * O3 Admissions (the office, the head, the owner; comps P4 O3 and O3s, `designs/plan-92/build/p4.mjs:35–49`).
 * Applications to accept, decline or ask more of; offline enrolment (the age gate, a payment made outside Adminium,
 * D4); guardian links by state, and the office's check outside the app that makes a minor's link active (D45).
 * Import (LA11): a file of students, each invited with a seven-day sign-in link, and a file of what each owns, its
 * course named by its code; checked line by line first, then written. Map: `workplan/92-t16/6-o3.md`.
 */
import { useEffect, useId, useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Radio } from "../../components/ui.tsx";
import { useI18n, type T } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/messages.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { fmtDay, fmtMoney } from "../../staff/format.ts";
import { Avatar, Btn, Card, Chip, Failed, Field, Loading, Note, NotYet, Sheet, Table, Tabs } from "../../staff/parts.tsx";
import { gaveTwoAnswers, saysTooYoung } from "./People.tsx";
import { parseCsv, toCsv } from "../../staff/csv.ts";
import type { ImportResult, Row, StaffPort } from "../../staff/port.ts";
import { currentTerm } from "../../staff/terms.ts";
import { say } from "../../staff/state.ts";

export const TABS = ["applications", "enrol", "import", "invitations", "links"] as const;
export type Tab = (typeof TABS)[number];

export interface AdmissionsData {
  people: Row[];
  applications: Row[];
  links: Row[];
  classes: Row[];
  courses: Row[];
  offers: Row[];
  programmes: Row[];
  terms: Row[];
  enrolments: Row[];
  staff: Row[];
  settings: Row;
}

const REFS = ["people", "applications", "guardian_links", "classes", "courses", "offers", "programmes", "terms", "enrolments", "staff", "settings"] as const;

export async function loadAdmissions(port: StaffPort): Promise<AdmissionsData> {
  const [people, applications, links, classes, courses, offers, programmes, terms, enrolments, staff, settings] = await Promise.all(REFS.map((r) => port.rows(r)));
  return { people: people!, applications: applications!, links: links!, classes: classes!, courses: courses!, offers: offers!, programmes: programmes!, terms: terms!, enrolments: enrolments!, staff: staff!, settings: settings![0] ?? {} };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const byId = (rows: Row[], id: unknown) => rows.find((r) => str(r["id"]) === str(id));
const first = (name: string) => name.split(" ")[0] ?? name;

/** Whole years from a birth date to a day (`YYYY-MM-DD`); null when the date isn't known. */
export function ageOn(birth: unknown, today: string): number | null {
  if (typeof birth !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(birth)) return null;
  const [by, bm, bd] = birth.slice(0, 10).split("-").map(Number) as [number, number, number];
  const [ty, tm, td] = today.split("-").map(Number) as [number, number, number];
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** A link as the office reads it (D45): active; waiting for the office's check (a minor); waiting for the adult student; ended. */
export type LinkView = { key: "active" } | { key: "office" } | { key: "student"; student: string } | { key: "ended"; by: string; on: string };
export function linkView(link: Row, student: Row | undefined): LinkView {
  if (link["state"] === "active") return { key: "active" };
  if (link["state"] === "ended") return { key: "ended", by: str(link["ended_by"]), on: str(link["ended_at"]) };
  return student?.["minor"] === true ? { key: "office" } : { key: "student", student: first(str(student?.["name"])) };
}
const ORDER = { active: 0, office: 1, student: 2, ended: 3 };

/** The classes the office enrols into: those of terms not yet over. */
export const openClasses = (d: AdmissionsData, today: string) =>
  d.classes.filter((c) => {
    const term = byId(d.terms, c["term_id"]);
    return term === undefined || str(term["ends_on"]) >= today;
  });

/** The price of a class's course on sale, if it has one (a school year's fees are invoiced instead: O5). */
export const priceOf = (d: AdmissionsData, cls: Row | undefined) => {
  const offer = d.offers.find((o) => str(o["course_id"]) === str(cls?.["course_id"]) && o["state"] === "on_sale" && o["bundle"] !== true);
  return offer === undefined ? null : Number(offer["price"]);
};

export const PAID = ["none", "bank", "cash", "other"] as const;
export type Paid = (typeof PAID)[number];
export interface EnrolInput {
  personId: string | null;
  /** A new person, invited, when none was picked. */
  name: string;
  email: string;
  classId: string;
  paid: Paid;
  amount: string;
}

/** The office's enrolment: the checks, then a person if new, an outside payment if one was made (D4), the enrolment. */
export async function enrol(port: StaffPort, d: AdmissionsData, input: EnrolInput, t: T): Promise<{ enrolment: Row; person: Row; payment: Row | null }> {
  const today = port.today();
  const cls = byId(d.classes, input.classId);
  if (cls === undefined) throw new Error(t("o3.pickClass"));
  let person = input.personId === null ? undefined : byId(d.people, input.personId);
  if (person === undefined) {
    if (input.name.trim() === "" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email.trim())) throw new Error(t("o3.needPerson"));
    if (d.people.some((p) => str(p["email"]).toLowerCase() === input.email.trim().toLowerCase())) throw new Error(t("o3.emailTaken"));
  } else {
    const age = ageOn(person["birth_date"], today);
    const min = Number(d.settings["minimum_age"] ?? 16);
    if (age !== null && age < min) throw new Error(t("o3.underAge", { name: str(person["name"]), min }));
    if (d.enrolments.some((e) => str(e["person_id"]) === str(person!["id"]) && str(e["course_id"]) === str(cls["course_id"]) && e["state"] !== "ended")) throw new Error(t("o3.already", { name: str(person!["name"]) }));
  }
  const amount = Number(input.amount);
  if (input.paid !== "none" && !(amount > 0)) throw new Error(t("o3.needAmount"));
  const now = new Date().toISOString();
  if (person === undefined) person = await invite(port, { name: input.name.trim(), email: input.email.trim().toLowerCase() }, now);
  const payment = input.paid === "none" ? null : await port.create("payments", { amount, currency: port.currency(), method: input.paid, paid_at: now });
  const enrolment = await port.create("enrolments", { person_id: person["id"], course_id: cls["course_id"], class_id: cls["id"], way: "office", written_by: "staff", starts_at: now, state: "active" });
  return { enrolment, person, payment };
}

export type Check = "letter" | "person";
/** D45: the office's check outside the app makes a minor's link active; the code is checked, never kept. */
export async function confirmLink(port: StaffPort, link: Row, how: Check, code: string, t: T): Promise<Row> {
  if (link["state"] !== "invited" || link["guardian_proved_at"] === null || link["guardian_proved_at"] === undefined) throw new Error(t("o3.notWaiting"));
  if (how === "letter" && code.trim().length < 4) throw new Error(t("o3.needCode"));
  return port.update("guardian_links", link["id"], { state: "active", office_confirmed_at: new Date().toISOString(), office_confirmed_by: (port.me().id ?? port.me().name).slice(0, 120), office_check: how === "letter" ? "code on a letter" : "in person, with ID" });
}

export const decide = (port: StaffPort, app: Row, state: "accepted" | "refused") => port.update("applications", app["id"], { state, decided_by: port.me().id });

/** "Ask for more": a conversation with the applicant, the office's question its first message. */
export async function askMore(port: StaffPort, app: Row, subject: string, body: string, t: T): Promise<Row> {
  if (body.trim() === "") throw new Error(t("o3.needQuestion"));
  const conv = await port.create("conversations", { person_id: app["person_id"], subject: subject.slice(0, 140), state: "open" });
  await port.create("conversation_messages", { conversation_id: conv["id"], from: "staff", staff_author: port.me().id, body: body.trim() });
  return conv;
}

/** A sentence with a date set in the mono face, as the comps set dates: the date goes where `{on}` was. */
export function Dated({ text, on }: { text: (on: string) => string; on: string }) {
  const [a, b] = text("\u0001").split("\u0001");
  return (
    <>
      {a}
      <span className="m">{on}</span>
      {b}
    </>
  );
}

/** An address shown as far as the office needs it: "m…@example.com". */
export const maskEmail = (email: unknown) => {
  const [user, host] = str(email).split("@");
  return host === undefined ? str(email) : `${(user ?? "").slice(0, 1)}…@${host}`;
};

/**
 * A new student, invited: Adminium writes the invitation their e-mail is sent on. Where the address already has an
 * account nobody opened, that one becomes the school's: what a stranger may have typed with it is replaced, and the
 * invitation ends its week of waiting.
 */
export async function invite(port: StaffPort, who: { name: string; email: string; language?: string }, now: string): Promise<Row> {
  const values = { name: who.name, ...(who.language === undefined || who.language === "" ? {} : { language: who.language }), state: "invited", invited_at: now, age_confirmed: false };
  const waiting = await port.unopened(who.email);
  if (waiting === null) return port.create("people", { ...values, email: who.email });
  const person = await port.update("people", waiting["id"], { ...values, minor: false, certificate_name: "initials" });
  await port.create("invitations", { person_id: waiting["id"] });
  return person;
}

/** The heads a file of students and a file of what each owns are read by (any order, any case). */
const PEOPLE_HEADS = { name: ["name", "student", "full name"], email: ["email", "e-mail", "mail"], language: ["language", "lang"] };
const OWNS_HEADS = { email: ["email", "e-mail", "student"], course: ["course", "code", "course code"] };
function cellsOf(text: string, heads: Record<string, string[]>): Record<string, string>[] {
  const [head, ...lines] = parseCsv(text);
  if (head === undefined) return [];
  const at = Object.fromEntries(Object.entries(heads).map(([key, names]) => [key, head.findIndex((h) => names.includes(h.toLowerCase()))]));
  return lines.map((cells) => Object.fromEntries(Object.entries(at).map(([key, i]) => [key, i < 0 ? "" : (cells[i] ?? "")])));
}

/**
 * O3's import (LA11): the students first, as invited (Adminium mails each their sign-in link; one already here is left
 * as they are), then what each owns, an enrolment the office gives, named by the student's address and the course's
 * code. Without `run`, the dry run of both.
 */
export async function importStudents(port: StaffPort, students: string, owns: string, run: boolean, now: string): Promise<{ people: ImportResult | null; owns: ImportResult | null; invited?: number }> {
  const people = cellsOf(students, PEOPLE_HEADS).filter((r) => r["email"] !== "");
  const places = cellsOf(owns, OWNS_HEADS).filter((r) => r["email"] !== "");
  const peopleCsv = toCsv([["name", "email", "language", "state", "invited_at"], ...people.map((r) => [r["name"] ?? "", r["email"]!.toLowerCase(), r["language"] ?? "", "invited", now])]);
  const ownsCsv = toCsv([["student", "course", "way", "state", "written_by", "starts_at"], ...places.map((r) => [r["email"]!.toLowerCase(), r["course"] ?? "", "import", "active", "staff", now])]);
  // Who is here before the file: the students it brings in are the others (an address is one person).
  const before = run && people.length > 0 ? new Set((await port.rows("people")).map((r) => String(r["email"] ?? "").toLowerCase())) : new Set<string>();
  const p =
    people.length === 0
      ? null
      : await port.importFile("people", peopleCsv, ["name", "email", "language", "state", "invited_at"].map((c) => ({ from: c, to: c })), { mode: "skip", matchColumn: "email", run });
  const o =
    places.length === 0
      ? null
      : await port.importFile(
          "enrolments",
          ownsCsv,
          [
            { from: "student", to: "person_id", by: "email" },
            { from: "course", to: "course_id", by: "code" },
            ...["way", "state", "written_by", "starts_at"].map((c) => ({ from: c, to: c })),
          ],
          // Its students are checked against the file of students only once they are here: run after them.
          { mode: "insert", run },
        );
  // The students this file brought in: a file of their invitations follows, and Adminium e-mails each their sign-in link
  // as it does one added at the desk. An account nobody had opened becomes the school's, one by one.
  let invited = 0;
  if (run && p !== null && p.done !== null) {
    const typed = new Map(people.map((r) => [r["email"]!.toLowerCase(), r]).filter(([e]) => !before.has(e as string)) as [string, Record<string, string>][]);
    const here = new Set((await port.rows("people")).map((r) => String(r["email"] ?? "").toLowerCase()));
    const brought = [...typed.keys()].filter((e) => here.has(e));
    if (brought.length > 0) {
      const sent = await port.importFile("invitations", toCsv([["student", "on"], ...brought.map((e) => [e, now])]), [{ from: "student", to: "person_id", by: "email" }, { from: "on", to: "created_at" }], { mode: "insert", run: true });
      invited = sent.done?.inserted ?? 0;
    }
    for (const [email, r] of typed) {
      if (here.has(email) || (await port.unopened(email)) === null) continue;
      await invite(port, { name: r["name"] ?? "", email, language: r["language"] ?? "" }, now);
      invited += 1;
    }
  }
  return { people: p, owns: o, invited };
}

function ImportCard({ port }: { port: StaffPort }) {
  const { t } = useI18n();
  const id = useId();
  const [students, setStudents] = useState("");
  const [owns, setOwns] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ people: ImportResult | null; owns: ImportResult | null; run: boolean } | null>(null);
  const go = (run: boolean) => {
    setBusy(true);
    importStudents(port, students, owns, run, new Date().toISOString())
      .then(
        (r) => {
          setResult({ ...r, run });
          if (run) say(t("o3.importWritten"));
        },
        (e: unknown) => say(e instanceof Error ? e.message : String(e)),
      )
      .finally(() => setBusy(false));
  };
  const can = port.me().can("people", "create") && port.me().can("enrolments", "create");
  const report = (label: string, r: ImportResult | null) =>
    r === null ? null : (
      <div className="col" style={{ gap: 6 }}>
        <p>
          <b>{label}</b> · {t("o3.importChecked", { valid: r.valid, total: r.total, invalid: r.invalid })}
          {r.done !== null ? ` · ${t("o3.importDone", { added: r.done.inserted, here: r.done.alreadyHere })}` : ""}
        </p>
        {r.issues.length > 0 ? <Table label={t("o3.importIssues")} cols={[t("o3.importLine"), t("o3.importWhy")]} rows={r.issues.map((i) => [String(i.row), i.message])} /> : null}
      </div>
    );
  return (
    <Card title={t("o3.import")}>
      <p className="sub">{t("o3.importSub")}</p>
      {!can ? (
        <Note>{t("o3.noEnrolRight")}</Note>
      ) : (
        <div className="col" style={{ gap: 12 }}>
          <Field id={`${id}-people`} label={t("o3.importPeople")}>
            <textarea id={`${id}-people`} className="in m" rows={5} placeholder="name,email,language" value={students} onChange={(e) => setStudents(e.currentTarget.value)} />
          </Field>
          <Field id={`${id}-owns`} label={t("o3.importOwns")}>
            <textarea id={`${id}-owns`} className="in m" rows={5} placeholder="email,course" value={owns} onChange={(e) => setOwns(e.currentTarget.value)} />
          </Field>
          <p className="tiny">{t("o3.importHint")}</p>
          <div className="row" style={{ gap: 8 }}>
            <Btn disabled={busy || (students.trim() === "" && owns.trim() === "")} onClick={() => go(false)}>
              {t("o3.importCheck")}
            </Btn>
            <Btn kind="primary" disabled={busy || result === null || result.run} onClick={() => go(true)}>
              {t("o3.importRun")}
            </Btn>
          </div>
          {result !== null ? (
            <div className="col" style={{ gap: 10 }}>
              {report(t("o3.importPeople"), result.people)}
              {report(t("o3.importOwns"), result.owns)}
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}

export default function Admissions({ port, preload, tab: start = "applications", sheet: startSheet = null }: ScreenProps & { preload?: AdmissionsData; tab?: Tab; sheet?: { confirm: string } | null }) {
  const { t } = useI18n();
  const [d, setD] = useState<AdmissionsData | null>(preload ?? null);
  const [tab, setTab] = useState<Tab>(start);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(startSheet?.confirm ?? null);
  const [asking, setAsking] = useState<string | null>(null);
  const [pickedTerm, setTerm] = useState<string | null>(null);

  const load = () => {
    setError(null);
    loadAdmissions(port)
      .then(setD)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("staffnav.admissions");
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;

  const me = port.me();
  const today = port.today();
  const terms = [...d.terms].filter((x) => str(x["ends_on"]) >= today).sort((a, b) => str(a["starts_on"]).localeCompare(str(b["starts_on"])));
  const termId = pickedTerm ?? str(currentTerm(d.terms, today)?.["id"] ?? terms[0]?.["id"] ?? "");
  const zone = port.zone();
  const person = (id: unknown) => byId(d.people, id);
  const name = (id: unknown) => str(person(id)?.["name"]);
  const staffName = (v: unknown) => str(d.staff.find((s) => str(s["user_id"]) === str(v))?.["name"] ?? v);
  const replace = (key: keyof AdmissionsData, row: Row) => setD((cur) => (cur === null ? cur : { ...cur, [key]: (cur[key] as Row[]).map((r) => (str(r["id"]) === str(row["id"]) ? { ...r, ...row } : r)) }));

  const waiting = d.applications.filter((a) => a["state"] === "sent");
  const applications = (
    <Card title={t("o3.applications")} right={<Chip tone={waiting.length > 0 ? "t-warn" : "t-n"}>{waiting.length}</Chip>}>
      {waiting.length === 0 ? <p className="tiny">{t("o3.noApplications")}</p> : null}
      {waiting.map((a) => (
        <Application
          key={str(a["id"])}
          app={a}
          who={name(a["person_id"])}
          what={[str(byId(d.programmes, a["programme_id"])?.["title"]), str(byId(d.terms, a["term_id"])?.["name"])].filter((x) => x !== "").join(" — ")}
          sent={fmtDay(str(a["created_at"]), zone)}
          answers={port.extra?.answers?.[str(a["id"])] ?? null}
          can={me.can("applications", "update")}
          onDecide={async (state) => {
            const saved = await decide(port, a, state);
            replace("applications", saved);
            say(t(state === "accepted" ? "o3.accepted" : "o3.declined", { name: name(a["person_id"]) }), () =>
              void port.update("applications", a["id"], { state: "sent", decided_by: null }).then((r) => replace("applications", r)),
            );
          }}
          onAsk={() => setAsking(str(a["id"]))}
        />
      ))}
    </Card>
  );

  const links = [...d.links]
    .map((l) => ({ l, v: linkView(l, person(l["student_id"])) }))
    .sort((a, b) => ORDER[a.v.key] - ORDER[b.v.key] || str(a.l["created_at"]).localeCompare(str(b.l["created_at"])));
  const chipOf = (l: Row, v: LinkView): ReactNode => {
    switch (v.key) {
      case "active":
        return <Chip tone="t-pos">{t("o3.link.active")}</Chip>;
      case "office":
        return (
          <span className="row wrap" style={{ gap: 6 }}>
            <Chip tone="t-warn">{t("o3.link.office")}</Chip>
            {me.can("guardian_links", "update") ? (
              <Btn kind="primary" small onClick={() => setConfirming(str(l["id"]))}>
                {t("o3.confirmBtn")}
              </Btn>
            ) : null}
          </span>
        );
      case "student":
        return <Chip>{t("o3.link.student", { name: v.student })}</Chip>;
      case "ended":
        return <Chip>{v.by === "student" ? t("o3.link.endedBy", { name: first(name(l["student_id"])), on: fmtDay(v.on, zone) }) : t(`o3.link.ended.${v.by === "" ? "office" : v.by}` as MessageKey, { on: fmtDay(v.on, zone) })}</Chip>;
    }
  };
  const studentCell = (id: unknown) => {
    const age = ageOn(person(id)?.["birth_date"], today);
    return age === null ? name(id) : `${name(id)} · ${age}`;
  };
  const linksCard = (
    <Card title={t("o3.links")}>
      <Table label={t("o3.links")} cols={[t("o3.guardian"), t("o3.student"), t("o3.state")]} rows={links.map(({ l, v }) => [name(l["guardian_id"]), studentCell(l["student_id"]), chipOf(l, v)])} rowKey={(i) => str(links[i]!.l["id"])} />
      <p className="tiny">{t("o3.noWayAround")}</p>
    </Card>
  );

  const enrolCard = me.can("enrolments", "create") ? <Enrol port={port} d={d} termId={termId} onDone={(r) => setD({ ...d, enrolments: [...d.enrolments, r.enrolment], people: d.people.some((p) => p["id"] === r.person["id"]) ? d.people : [...d.people, r.person] })} /> : null;

  const invited = d.people.filter((p) => p["invited_at"] !== null && p["invited_at"] !== undefined && p["state"] === "invited");
  const invitations = (
    <Card title={t("o3.invitations")}>
      {invited.length === 0 ? (
        <p className="tiny">{t("o3.noInvitations")}</p>
      ) : (
        <Table
          label={t("o3.invitations")}
          cols={[t("o3.to"), t("o3.sent"), t("o3.state")]}
          rows={invited.map((p) => [
            maskEmail(p["email"]),
            <span className="m">{fmtDay(str(p["invited_at"]), zone)}</span>,
            p["bounced_at"] !== null && p["bounced_at"] !== undefined ? (
              <Chip tone="t-danger" icon="mail-x">
                {t("o3.bounced")}
              </Chip>
            ) : (
              <Chip>{t("o3.expires", { on: fmtDay(new Date(Date.parse(str(p["invited_at"])) + 7 * 864e5).toISOString(), zone) })}</Chip>
            ),
          ])}
        />
      )}
      {port.source === "live" ? <NotYet what={t("o3.bounceWatch")} /> : null}
    </Card>
  );

  const tooYoung = d.people.filter((p) => saysTooYoung(p) && !gaveTwoAnswers(p));
  const twoAnswers = d.people.filter(gaveTwoAnswers);

  const body: Record<Tab, ReactNode> = {
    applications: (
      <div className="s-cols r15">
        <div className="col" style={{ gap: 16 }}>
          {applications}
          {linksCard}
        </div>
        {enrolCard}
      </div>
    ),
    enrol: <div style={{ maxWidth: 560 }}>{enrolCard ?? <Note>{t("o3.noEnrolRight")}</Note>}</div>,
    import: <div style={{ maxWidth: 820 }}>{<ImportCard port={port} />}</div>,
    invitations: <div style={{ maxWidth: 720 }}>{invitations}</div>,
    links: <div style={{ maxWidth: 820 }}>{linksCard}</div>,
  };

  const confirmRow = confirming === null ? undefined : byId(d.links, confirming);
  const askRow = asking === null ? undefined : byId(d.applications, asking);
  return (
    <Page
      title={title}
      {...(terms.length > 0 ? { picker: <Picker label={t("o8.term")} value={termId} options={terms.map((x) => ({ key: str(x["id"]), label: `${str(x["school_year"])} · ${str(x["name"])}` }))} onPick={setTerm} /> } : {})}
    >
      <Tabs label={title} tabs={TABS.map((k) => ({ key: k, label: t(`o3.tab.${k}` as MessageKey) }))} selected={tab} onSelect={setTab} />
      {tooYoung.length > 0 ? (
        <Note tone="t-danger" icon="circle-alert">
          {t("o3.tooYoung", { names: tooYoung.map((p) => str(p["name"])).join(", ") })}
        </Note>
      ) : null}
      {twoAnswers.length > 0 ? (
        <Note tone="t-danger" icon="circle-alert">
          {t("o3.twoAnswers", { names: twoAnswers.map((p) => str(p["name"])).join(", ") })}
        </Note>
      ) : null}
      {body[tab]}
      {confirmRow !== undefined ? (
        <ConfirmLink
          port={port}
          link={confirmRow}
          guardian={name(confirmRow["guardian_id"])}
          student={name(confirmRow["student_id"])}
          staffName={staffName}
          onDone={(row) => replace("links", row)}
          onClose={() => setConfirming(null)}
        />
      ) : null}
      {askRow !== undefined ? <AskMore port={port} app={askRow} who={name(askRow["person_id"])} onClose={() => setAsking(null)} /> : null}
    </Page>
  );
}

function Application({ app, who, what, sent, answers, can, onDecide, onAsk }: { app: Row; who: string; what: string; sent: string; answers: [string, string][] | null; can: boolean; onDecide: (s: "accepted" | "refused") => Promise<void>; onAsk: () => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = (s: "accepted" | "refused") => {
    setBusy(true);
    setProblem(null);
    onDecide(s)
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  return (
    <div className="card pad-s col" style={{ gap: 8 }} data-application={str(app["id"])}>
      <div className="row">
        <Avatar name={who} size={28} />
        <span className="grow">
          <b>{who}</b>
          {what !== "" ? ` · ${what}` : ""}
          <br />
          <span className="tiny">
            {t("o3.sentOn")} <span className="m">{sent}</span>
          </span>
        </span>
      </div>
      {answers === null ? <p className="tiny">{t("o3.answersInForms")}</p> : <Table label={t("o3.answers")} cols={[t("o3.question"), t("o3.answer")]} rows={answers.map(([q, a]) => [q, a])} />}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
      {can ? (
        <div className="row wrap">
          <Btn kind="primary" small disabled={busy} onClick={() => run("accepted")}>
            {t("o3.accept")}
          </Btn>
          <Btn small disabled={busy} onClick={() => run("refused")}>
            {t("o3.decline")}
          </Btn>
          <Btn kind="quiet" small disabled={busy} onClick={onAsk}>
            {t("o3.askMore")}
          </Btn>
        </div>
      ) : null}
    </div>
  );
}

function Enrol({ port, d, termId, onDone }: { port: StaffPort; d: AdmissionsData; termId: string | null; onDone: (r: { enrolment: Row; person: Row }) => void }) {
  const { t } = useI18n();
  const id = useId();
  const open = openClasses(d, port.today());
  const inTerm = open.filter((c) => str(c["term_id"]) === termId);
  const classes = inTerm.length > 0 ? inTerm : open;
  const [who, setWho] = useState("");
  const [email, setEmail] = useState("");
  const [chosen, setClassId] = useState<string | null>(null);
  const classId = chosen !== null && classes.some((c) => str(c["id"]) === chosen) ? chosen : str(classes[0]?.["id"]);
  const [paid, setPaid] = useState<Paid>("bank");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const picked = d.people.find((p) => str(p["name"]).toLowerCase() === who.trim().toLowerCase());
  const cls = byId(d.classes, classId);
  const price = priceOf(d, cls);
  const shownAmount = amount !== "" ? amount : price !== null ? String(price) : "";
  const min = Number(d.settings["minimum_age"] ?? 16);
  const go = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const r = await enrol(port, d, { personId: picked === undefined ? null : str(picked["id"]), name: who, email, classId, paid, amount: shownAmount }, t);
      onDone(r);
      say(t("o3.enrolled", { name: str(r.person["name"]), cls: str(cls?.["name"]) }));
      setWho("");
      setEmail("");
      setAmount("");
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title={t("o3.offline")}>
      <Field id={`${id}-p`} label={t("o3.person")}>
        <input id={`${id}-p`} className="in" list={`${id}-pl`} value={who} onChange={(e) => setWho(e.target.value)} autoComplete="off" />
      </Field>
      <datalist id={`${id}-pl`}>
        {d.people.map((p) => (
          <option key={str(p["id"])} value={str(p["name"])} />
        ))}
      </datalist>
      {who.trim() !== "" && picked === undefined ? (
        <Field id={`${id}-e`} label={t("o3.newEmail")} hint={t("o3.newEmailHint", { name: who.trim() })}>
          <input id={`${id}-e`} className="in" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
      ) : null}
      <Field id={`${id}-c`} label={t("o3.class")}>
        <select id={`${id}-c`} className="in" value={classId} onChange={(e) => setClassId(e.target.value)}>
          {classes.map((c) => (
            <option key={str(c["id"])} value={str(c["id"])}>
              {str(c["name"])}
              {byId(d.terms, c["term_id"]) !== undefined ? ` — ${str(byId(d.terms, c["term_id"])!["school_year"])}` : ""}
            </option>
          ))}
        </select>
      </Field>
      <Field id={`${id}-w`} label={t("o3.paid")} hint={paid === "none" ? t("o3.paidNoneHint") : t("o3.paidHint", { how: t(`o3.paid.${paid}` as MessageKey) })}>
        <select id={`${id}-w`} className="in" value={paid} onChange={(e) => setPaid(e.target.value as Paid)}>
          {PAID.map((p) => (
            <option key={p} value={p}>
              {p === "none" ? t("o3.paid.none") : t("o3.outside", { how: t(`o3.paid.${p}` as MessageKey) })}
            </option>
          ))}
        </select>
      </Field>
      {paid !== "none" ? (
        <Field id={`${id}-a`} label={t("o3.amount", { currency: port.currency() })} hint={price !== null ? t("o3.amountHint", { price: fmtMoney(price, port.currency()) }) : undefined}>
          <input id={`${id}-a`} className="in m" inputMode="decimal" value={shownAmount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} />
        </Field>
      ) : null}
      <p className="tiny">{t("o3.ageGate", { min })}</p>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
      <Btn kind="primary" small disabled={busy || who.trim() === ""} aria-busy={busy} onClick={() => void go()}>
        {t("o3.enrol")}
      </Btn>
    </Card>
  );
}

export function ConfirmLink({ port, link, guardian, student, staffName, onDone, onClose, done: startDone = null }: { port: StaffPort; link: Row; guardian: string; student: string; staffName: (v: unknown) => string; onDone: (r: Row) => void; onClose: () => void; done?: Row | null }) {
  const { t } = useI18n();
  const id = useId();
  const [how, setHow] = useState<Check>("letter");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<Row | null>(startDone);
  const g = first(guardian);
  const s = first(student);
  const zone = port.zone();
  if (done !== null)
    return (
      <Sheet title={t("o3.confirmTitle", { guardian, student: s })} onClose={onClose} foot={<Btn onClick={onClose}>{t("o3.close")}</Btn>}>
        <Note tone="t-pos" icon="circle-check">
          <b>{t("o3.activeB")}</b> <Dated on={fmtDay(str(done["office_confirmed_at"]), zone)} text={(on) => t("o3.activeLine", { guardian, student: s, how: t(done["office_check"] === "in person, with ID" ? "o3.check.personShort" : "o3.check.letterShort"), on, by: staffName(done["office_confirmed_by"]) })} />
        </Note>
      </Sheet>
    );
  const go = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const row = await confirmLink(port, link, how, code, t);
      onDone(row);
      setDone({ ...link, ...row });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      title={t("o3.confirmTitle", { guardian, student: s })}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("o3.cancel")}
          </Btn>
          <Btn kind="primary" disabled={busy} aria-busy={busy} onClick={() => void go()}>
            {t("o3.makeActive")}
          </Btn>
        </>
      }
    >
      <p className="sub">
        <Dated on={fmtDay(str(link["guardian_proved_at"]), zone)} text={(on) => t("o3.confirmSub", { guardian: g, on })} />
      </p>
      {/* LA46 (T19b A3): a proof is of a mailbox, so a new address takes the link back to invited. */}
      <p className="tiny">{t("o3.addressNote")}</p>
      <fieldset className="col" style={{ border: "none", padding: 0, margin: 0, gap: 8 }}>
        <legend className="lbl" style={{ marginBottom: 6 }}>
          {t("o3.howChecked")}
        </legend>
        <Radio name={`${id}-h`} checked={how === "letter"} onChange={() => setHow("letter")} label={t("o3.check.letter")} sub={t("o3.check.letterSub", { student: s })} />
        <Radio name={`${id}-h`} checked={how === "person"} onChange={() => setHow("person")} label={t("o3.check.person")} />
      </fieldset>
      {how === "letter" ? (
        <Field id={`${id}-c`} label={t("o3.codeBack", { guardian: g })} hint={t("o3.codeHint")}>
          <input id={`${id}-c`} className="in m" style={{ letterSpacing: ".12em" }} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" />
        </Field>
      ) : null}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Sheet>
  );
}

function AskMore({ port, app, who, onClose }: { port: StaffPort; app: Row; who: string; onClose: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await askMore(port, app, t("o3.askSubject"), text, t);
      say(t("o3.asked", { name: who }));
      onClose();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      title={t("o3.askTitle", { name: who })}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("o3.cancel")}
          </Btn>
          <Btn kind="primary" disabled={busy || text.trim() === ""} onClick={() => void go()}>
            {t("o3.send")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-q`} label={t("o3.yourQuestion")} hint={t("o3.askHint", { name: first(who) })}>
        <textarea id={`${id}-q`} className="in" style={{ minHeight: 110 }} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Sheet>
  );
}

