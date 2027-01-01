/**
 * E14 Certificates (teachers, the head, the owner; comp P3 E14 and E14s, `designs/plan-92/build/p3.mjs:71–77`).
 * Who finished without one, and giving one by hand: a yes on the enrolment, and Adminium makes the certificate. The
 * certificates issued, each with its state; revoking one in two steps with a reason the student is sent; the look
 * (one print layout, the school's words from the settings), a course's expiry and whether it needs a passed check
 * (D54). Expiry is stamped on a certificate when it is issued (`lib/certificates.ts`), so a change here moves no
 * certificate already out. Map: `workplan/92-t18/2-certificates.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { certificateState, EXPIRY_MONTHS, type CertificateState } from "../../lib/certificates.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { Btn, Card, Chip, Dialog, Failed, Field, Icon, IconBtn, Loading, Mono, Note, Table } from "../../staff/parts.tsx";
import type { Row, StaffMe, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";

export interface CertData {
  settings: Row | null;
  courses: Row[];
  staff: Row[];
  courseStaff: Row[];
  people: Row[];
  certificates: Row[];
  enrolments: Row[];
}
const REFS = ["settings", "courses", "staff", "course_staff", "people", "certificates", "enrolments"] as const;
export async function loadCertificates(port: StaffPort): Promise<CertData> {
  const [settings, courses, staff, courseStaff, people, certificates, enrolments] = (await Promise.all(REFS.map((r) => port.rows(r)))) as Row[][];
  return { settings: settings![0] ?? null, courses: courses!, staff: staff!, courseStaff: courseStaff!, people: people!, certificates: certificates!, enrolments: enrolments! };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const same = (a: unknown, b: unknown) => str(a) === str(b);
const dayOf = (v: unknown) => str(v).slice(0, 10);

/** "All my courses": the picker's first choice. */
export const ALL_COURSES = "all";

/**
 * The courses a person keeps certificates for: a teacher's own (on `course_staff`, or their own course), everyone
 * else's every course that gives one or has given one.
 */
export function certCoursesFor(d: CertData, me: StaffMe): Row[] {
  const staffIds = new Set(d.staff.filter((s) => same(s["user_id"], me.id)).map((s) => str(s["id"])));
  const own = (c: Row) => d.courseStaff.some((x) => same(x["course_id"], c["id"]) && staffIds.has(str(x["staff_id"]))) || staffIds.has(str(c["instructor_id"]));
  const gives = (c: Row) => c["certificate_on"] === true || d.certificates.some((x) => same(x["course_id"], c["id"]));
  const mine = me.role === "teacher" || me.role === "assistant" || me.role === "instructor";
  return d.courses.filter((c) => (mine ? own(c) : gives(c))).sort((a, b) => str(a["title"]).localeCompare(str(b["title"])));
}

export interface Issued {
  row: Row;
  student: string;
  course: string;
  state: CertificateState;
  initials: boolean;
}

/**
 * The certificates a course (or all a person's courses) issued, newest first. A school year's certificate (from a
 * report card, no course) is listed only under "All" and only for those who keep every course.
 */
export function issuedFor(d: CertData, me: StaffMe, courseId: string, today: string): Issued[] {
  const courses = certCoursesFor(d, me);
  const ids = new Set(courseId === ALL_COURSES ? courses.map((c) => str(c["id"])) : [courseId]);
  const everyCourse = courseId === ALL_COURSES && !(me.role === "teacher" || me.role === "assistant" || me.role === "instructor");
  const listed = d.certificates.filter((c) => (c["course_id"] === null || c["course_id"] === undefined ? everyCourse : ids.has(str(c["course_id"]))));
  return listed
    .map((row) => {
      const person = d.people.find((p) => same(p["id"], row["person_id"]));
      const course = d.courses.find((c) => same(c["id"], row["course_id"]));
      return {
        row,
        student: str(row["full_name"]) || str(person?.["name"]),
        course: str(course?.["title"]) || str(row["title"]),
        state: certificateState({ revokedAt: row["revoked_at"] === null || row["revoked_at"] === undefined ? null : str(row["revoked_at"]), expiresOn: row["expires_on"] === null || row["expires_on"] === undefined ? null : dayOf(row["expires_on"]) }, today),
        initials: person?.["certificate_name"] !== "full",
      };
    })
    .sort((a, b) => dayOf(b.row["issued_on"]).localeCompare(dayOf(a.row["issued_on"])) || str(b.row["id"]).localeCompare(str(a.row["id"]), "en", { numeric: true }));
}

export interface Due {
  enrolment: Row;
  student: string;
  course: string;
  /** The day the course was completed; null for one completed before this was counted, or not completed. */
  finishedOn: string | null;
  finished: boolean;
}

/**
 * Who is enrolled in a course that gives certificates and has none: those who finished it first (their course needs a
 * passed check, or they finished before certificates came by themselves), and everybody else a certificate may be given
 * to by hand. Nobody whose enrolment ended, or whose purchase was given back. One that was revoked stands as given,
 * Adminium makes one an enrolment; and so does one just asked for, which is made in the moment after.
 */
export function dueFor(d: CertData, me: StaffMe, courseId: string): Due[] {
  const courses = certCoursesFor(d, me).filter((c) => c["certificate_on"] === true && (courseId === ALL_COURSES || same(c["id"], courseId)));
  const byId = new Map(courses.map((c) => [str(c["id"]), c]));
  const given = new Set(d.certificates.map((c) => str(c["enrolment_id"])));
  return d.enrolments
    .filter((e) => byId.has(str(e["course_id"])) && !given.has(str(e["id"])) && e["certify_asked"] !== true && e["state"] !== "ended" && Number(e["purchase_open"] ?? 1) === 1)
    .map((e) => ({
      enrolment: e,
      student: str(d.people.find((p) => same(p["id"], e["person_id"]))?.["name"]),
      course: str(byId.get(str(e["course_id"]))!["title"]),
      finishedOn: e["completed_at"] === null || e["completed_at"] === undefined ? null : str(e["completed_at"]),
      finished: Number(e["complete"]) === 1 || (e["completed_at"] !== null && e["completed_at"] !== undefined),
    }))
    .filter((x) => x.student !== "")
    .sort((a, b) => a.course.localeCompare(b.course) || a.student.localeCompare(b.student));
}

/** Give a certificate by hand (the head, or a teacher on their own course): a yes, and Adminium makes it, dated today. */
export const issueByHand = (port: StaffPort, due: Pick<Due, "enrolment">): Promise<Row> => port.update("enrolments", due.enrolment["id"], { certify_asked: true });

/** Who may: the head and the owner, and a teacher. The office keeps enrolments and gives no certificate. */
export const mayIssue = (me: StaffMe): boolean => me.can("enrolments", "update") && (me.role === "head" || me.role === "owner" || me.role === "teacher");

export function stateChip(i: Pick<Issued, "state" | "initials">, t: T): { text: string; tone: "t-pos" | "t-warn" | "t-danger" } {
  if (i.state === "revoked") return { text: t("e14.revoked"), tone: "t-danger" };
  if (i.state === "expired") return { text: t("e14.expired"), tone: "t-warn" };
  return { text: i.initials ? t("e14.validInitials") : t("e14.valid"), tone: "t-pos" };
}

export const expiryWords = (months: number | null, t: T): string => (months === null ? t("e14.never") : months % 12 === 0 ? t(months === 12 ? "e14.afterYear" : "e14.afterYears", { n: months / 12 }) : t("e14.afterMonths", { n: months }));

/**
 * Revoke a certificate: when, why (the student is told) and by whom. Refused without a reason, and for one already
 * revoked; Adminium refuses it for a certificate of a course that isn't the person's.
 */
export async function revoke(port: StaffPort, cert: Row, reason: string, at: string, t: T): Promise<Row> {
  const why = reason.trim();
  if (why === "") throw new Error(t("e14.needReason"));
  if (cert["revoked_at"] !== null && cert["revoked_at"] !== undefined) throw new Error(t("e14.already"));
  const me = port.me();
  return port.update("certificates", cert["id"], { revoked_at: at, revoked_reason: why.slice(0, 500), revoked_by: me.name.slice(0, 120) });
}

/** A course's certificate settings: whether it gives one, how long it is valid, whether a passed check is needed (D54). */
export async function saveCourseCertificate(port: StaffPort, course: Row, patch: { certificate_on?: boolean; certificate_months?: number | null; certificate_needs_check?: boolean }): Promise<Row> {
  if (patch.certificate_months !== undefined && patch.certificate_months !== null && !(EXPIRY_MONTHS as readonly (number | null)[]).includes(patch.certificate_months)) throw new Error(`certificate_months ${String(patch.certificate_months)}`);
  return port.update("courses", course["id"], patch);
}

/**
 * A course's certificate settings (E14's look card, and the panel T15's course editor E2 mounts on its Certificate
 * tab): gives one, expiry, needs a passed check. Each change is saved as it is made.
 */
export function CertificateSettings({ port, course, onSaved, withOn = false }: { port: StaffPort; course: Row; onSaved: () => void; withOn?: boolean }) {
  const { t } = useI18n();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const can = port.me().can("courses", "update");
  const save = (patch: Parameters<typeof saveCourseCertificate>[2]) => {
    setBusy(true);
    saveCourseCertificate(port, course, patch)
      .then(() => {
        say(t("e14.saved"));
        onSaved();
      })
      .catch((e: unknown) => say(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  const months = num(course["certificate_months"]);
  return (
    <>
      {withOn ? (
        <label className="row" htmlFor={`${id}-on`}>
          <input id={`${id}-on`} type="checkbox" checked={course["certificate_on"] === true} disabled={!can || busy} onChange={(e) => save({ certificate_on: e.target.checked })} />
          {t("e14.on")}
        </label>
      ) : null}
      <Field id={`${id}-ex`} label={t("e14.expiry")}>
        <select id={`${id}-ex`} className="in" value={months === null ? "" : String(months)} disabled={!can || busy} onChange={(e) => save({ certificate_months: e.target.value === "" ? null : Number(e.target.value) })}>
          {EXPIRY_MONTHS.map((m) => (
            <option key={String(m)} value={m === null ? "" : String(m)}>
              {expiryWords(m, t)}
            </option>
          ))}
          {months !== null && !(EXPIRY_MONTHS as readonly (number | null)[]).includes(months) ? <option value={String(months)}>{expiryWords(months, t)}</option> : null}
        </select>
      </Field>
      <label className="row" htmlFor={`${id}-rq`}>
        <input id={`${id}-rq`} type="checkbox" checked={course["certificate_needs_check"] === true} disabled={!can || busy} onChange={(e) => save({ certificate_needs_check: e.target.checked })} />
        {t("e14.needsCheck")}
      </label>
      <p className="tiny">{t("e14.expiryHelp")}</p>
    </>
  );
}

export default function Certificates({ port, preload, dialog: startDialog = false, courseId: startCourse = ALL_COURSES, today: fixedToday }: ScreenProps & { preload?: CertData; dialog?: boolean; courseId?: string; today?: string }) {
  const { t, locale } = useI18n();
  const [d, setD] = useState<CertData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [courseId, setCourseId] = useState(startCourse);
  const [dialog, setDialog] = useState(startDialog);
  const [byHand, setByHand] = useState(false);
  const [naming, setNaming] = useState<Issued | null>(null);
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());

  const load = () => {
    setError(null);
    loadCertificates(port)
      .then(setD)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("staffnav.certificates");
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;

  const me = port.me();
  const today = fixedToday ?? port.today();
  const courses = certCoursesFor(d, me);
  const course = courseId === ALL_COURSES ? null : (courses.find((c) => same(c["id"], courseId)) ?? null);
  const issued = issuedFor(d, me, course === null ? ALL_COURSES : courseId, today);
  const canRevoke = me.can("certificates", "update");
  const due = mayIssue(me) ? dueFor(d, me, course === null ? ALL_COURSES : courseId).filter((x) => !asked.has(str(x.enrolment["id"]))) : [];
  const finished = due.filter((x) => x.finished);
  const give = (x: Due): Promise<void> =>
    issueByHand(port, x).then(() => {
      say(t("e14.issuedSaid", { name: x.student }));
      setAsked((was) => new Set([...was, str(x.enrolment["id"])]));
      // Adminium makes it in the moment after the save.
      setTimeout(load, 2_000);
      setTimeout(load, 10_000);
    });
  const revocable = issued.filter((i) => i.state !== "revoked");
  const dateText = (v: unknown) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${dayOf(v)}T00:00:00Z`));

  const picker = (
    <Picker
      label={t("e15.course")}
      value={course === null ? ALL_COURSES : str(course["id"])}
      options={[{ key: ALL_COURSES, label: t("e14.allMine") }, ...courses.map((c) => ({ key: str(c["id"]), label: str(c["title"]) }))]}
      onPick={(k) => setCourseId(k)}
    />
  );

  const issuedCard = (
    <Card
      title={t("e14.issued")}
      right={
        <span className="row">
          {mayIssue(me) ? (
            <Btn small icon="award" onClick={() => setByHand(true)}>
              {t("e14.issueOpen")}
            </Btn>
          ) : null}
          {canRevoke && revocable.length > 0 ? (
            <Btn small kind="danger" onClick={() => setDialog(true)}>
              {t("e14.revokeOpen")}
            </Btn>
          ) : null}
        </span>
      }
    >
      {issued.length === 0 ? (
        <p className="sub">{t("e14.none")}</p>
      ) : (
        <Table
          label={title}
          cols={[t("e14.code"), t("e15.student"), t("e15.course"), t("e14.issuedOn"), "", ...(canRevoke ? [<span className="vh">{t("e14.rename")}</span>] : [])]}
          rowKey={(i) => str(issued[i]!.row["id"])}
          rows={issued.map((i) => {
            const chip = stateChip(i, t);
            return [
              <Mono>{str(i.row["code"])}</Mono>,
              i.student,
              i.course,
              <span title={str(i.row["issued_by"]) === "" ? undefined : t("e14.issuedBy", { name: str(i.row["issued_by"]) })}>
                <Mono>{dateText(i.row["issued_on"])}</Mono>
                {str(i.row["issued_by"]) === "" ? null : <span className="tiny" style={{ display: "block" }}>{t("e14.issuedBy", { name: str(i.row["issued_by"]) })}</span>}
              </span>,
              <span title={i.state === "revoked" ? str(i.row["revoked_reason"]) : i.row["expires_on"] ? t("e14.validUntil", { date: dateText(i.row["expires_on"]) }) : undefined}>
                <Chip tone={chip.tone}>{chip.text}</Chip>
              </span>,
              ...(canRevoke ? [<IconBtn icon="pencil" kind="quiet" label={t("e14.renameOf", { name: i.student })} onClick={() => setNaming(i)} />] : []),
            ];
          })}
        />
      )}
    </Card>
  );

  const dueCard =
    finished.length === 0 ? null : (
      <Card title={t("e14.due")}>
        <p className="tiny">{t("e14.dueHelp")}</p>
        <Table
          label={t("e14.due")}
          cols={[t("e15.student"), t("e15.course"), t("e14.finishedOn"), ""]}
          rowKey={(i) => str(finished[i]!.enrolment["id"])}
          rows={finished.map((x) => [
            x.student,
            x.course,
            <Mono>{x.finishedOn === null ? "" : dateText(x.finishedOn)}</Mono>,
            <Btn small aria-label={t("e14.issueTo", { name: x.student })} onClick={() => void give(x).catch((e: unknown) => say(e instanceof Error ? e.message : String(e)))}>
              {t("e14.issue")}
            </Btn>,
          ])}
        />
      </Card>
    );

  const look = (
    <Card title={t("e14.look")} right={<Chip>{t("e14.oneLayout")}</Chip>}>
      <div className="card pad col" style={{ background: "var(--surface-2)", textAlign: "center", gap: 6, alignItems: "center" }}>
        <span className="s-logo" aria-hidden="true">
          <Icon name="layout-grid" size={17} />
        </span>
        <p className="tiny">{str(d.settings?.["certificate_title"]) || t("e14.defaultTitle")}</p>
        <b>{course === null ? t("e14.pCourse") : str(course["title"])}</b>
        <p>{t("e14.pNameDate")}</p>
        <p className="tiny">{t("e14.pCheck")}</p>
      </div>
      {course === null ? <p className="tiny">{t("e14.pickCourse")}</p> : <CertificateSettings port={port} course={course} onSaved={load} />}
    </Card>
  );

  return (
    <Page title={title} picker={picker}>
      <div className="s-cols">
        <div className="col" style={{ gap: 16 }}>
          {dueCard}
          {issuedCard}
        </div>
        {look}
      </div>
      {byHand ? <IssueDialog due={due} onIssue={give} onClose={() => setByHand(false)} /> : null}
      {naming !== null ? <NameDialog port={port} cert={naming} onClose={() => setNaming(null)} onDone={load} /> : null}
      {dialog && revocable.length > 0 ? <RevokeDialog port={port} issued={revocable} dateText={dateText} onClose={() => setDialog(false)} onDone={load} /> : null}
    </Page>
  );
}

function IssueDialog({ due, onIssue, onClose }: { due: Due[]; onIssue: (x: Due) => Promise<void>; onClose: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const chosen = due.find((x) => same(x.enrolment["id"], pick)) ?? null;
  return (
    <Dialog
      title={t("e14.issueTitle")}
      width={480}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn
            kind="primary"
            disabled={busy || chosen === null}
            onClick={() => {
              if (chosen === null) return;
              setBusy(true);
              setProblem(null);
              onIssue(chosen)
                .then(onClose)
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("e14.issue")}
          </Btn>
        </>
      }
    >
      <p className="sub">{t("e14.issueHelp")}</p>
      {due.length === 0 ? (
        <p className="sub">{t("e14.issueNobody")}</p>
      ) : (
        <Field id={`${id}-w`} label={t("e15.student")}>
          <select id={`${id}-w`} className="in" value={pick} onChange={(e) => setPick(e.target.value)} data-autofocus>
            <option value="" />
            {due.map((x) => (
              <option key={str(x.enrolment["id"])} value={str(x.enrolment["id"])}>
                {`${x.student} · ${x.course}`}
              </option>
            ))}
          </select>
        </Field>
      )}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}

/** The name on a certificate is the one its holder had on the day; only the school corrects it. */
export const correctName = (port: StaffPort, cert: Row, name: string): Promise<Row> => port.update("certificates", cert["id"], { full_name: name.trim().slice(0, 120) });

function NameDialog({ port, cert, onClose, onDone }: { port: StaffPort; cert: Issued; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [name, setName] = useState(cert.student);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog
      title={t("e14.renameTitle")}
      width={480}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn
            kind="primary"
            disabled={busy || name.trim() === "" || name.trim() === cert.student}
            onClick={() => {
              setBusy(true);
              setProblem(null);
              correctName(port, cert.row, name)
                .then(() => {
                  say(t("e14.renameSaid"));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("e14.renameSave")}
          </Btn>
        </>
      }
    >
      <p className="sub">{t("e14.renameHelp")}</p>
      <Field id={`${id}-n`} label={t("e15.student")}>
        <input id={`${id}-n`} className="in" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} data-autofocus />
      </Field>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}

function RevokeDialog({ port, issued, dateText, onClose, onDone }: { port: StaffPort; issued: Issued[]; dateText: (v: unknown) => string; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [pick, setPick] = useState(str(issued[0]!.row["id"]));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const cert = issued.find((i) => same(i.row["id"], pick)) ?? issued[0]!;
  return (
    <Dialog
      title={t("e14.revokeTitle")}
      width={480}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn
            kind="danger"
            disabled={busy || reason.trim() === ""}
            aria-disabled={busy || reason.trim() === ""}
            onClick={() => {
              setBusy(true);
              setProblem(null);
              revoke(port, cert.row, reason, new Date().toISOString(), t)
                .then(() => {
                  say(t("e14.revokedSaid", { code: str(cert.row["code"]) }));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("e14.revoke")}
          </Btn>
        </>
      }
    >
      <p className="sub">{t("e14.revokeHelp")}</p>
      <Field id={`${id}-c`} label={t("e14.which")}>
        <select id={`${id}-c`} className="in" value={pick} onChange={(e) => setPick(e.target.value)}>
          {issued.map((i) => (
            <option key={str(i.row["id"])} value={str(i.row["id"])}>
              {`${str(i.row["code"])} · ${i.student} · ${i.course} · ${dateText(i.row["issued_on"])}`}
            </option>
          ))}
        </select>
      </Field>
      <Field id={`${id}-r`} label={t("e14.reason")}>
        <textarea id={`${id}-r`} className="in" maxLength={500} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} data-autofocus />
      </Field>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}
