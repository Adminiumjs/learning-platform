/**
 * O4 Instructors (the head, the office, the owner; comp P4 O4, `designs/plan-92/build/p4.mjs:50–55`). The school's
 * staff with their roles and second factor (CD210; Adminium asks the second factor, LA23); the review queue of an
 * open-teaching instructor's courses (D50); share rules (D58, kept by the Earnings add-on: its `rules` on a course, read
 * through the app's roles, changed by whoever holds its "Earnings · finance" role); applications to teach (LA12); and a hand-over of one
 * teacher's courses and classes to another. Map: `workplan/92-t16/7-o4.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/messages.ts";
import { sellWith, waitingOffer } from "../../lib/courses.ts";
import { earningsTable } from "../../staff/earnings.ts";
import { fmtMoney } from "../../staff/format.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { Avatar, Btn, Card, Chip, Dialog, Failed, Field, Icon, Loading, Note, NotYet, Table } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { say, useStaff } from "../../staff/state.ts";

export interface InstructorsData {
  staff: Row[];
  courses: Row[];
  /** Earnings' share rules on the school's courses, and its payees; none without Earnings. */
  rules: Row[];
  payees: Row[];
  courseStaff: Row[];
  classStaff: Row[];
  classes: Row[];
}

export async function loadInstructors(port: StaffPort): Promise<InstructorsData> {
  const [staff, courses, courseStaff, classStaff, classes] = await Promise.all(["staff", "courses", "course_staff", "class_staff", "classes"].map((r) => port.rows(r)));
  const earnings = async (table: string) => (port.addOns().includes("earnings") && port.me().can(earningsTable(table), "read") ? port.rows(earningsTable(table)) : []);
  const [rules, payees] = await Promise.all([earnings("rules"), earnings("payees")]);
  return { staff: staff!, courses: courses!, rules: rules.filter(onCourse), payees, courseStaff: courseStaff!, classStaff: classStaff!, classes: classes! };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const byId = (rows: Row[], id: unknown) => rows.find((r) => str(r["id"]) === str(id));
export const KINDS = ["teacher", "instructor", "assistant", "office", "finance", "head"] as const;

/** The role as the comp words it: the owner who also heads the school is "Owner and head". */
export const roleLabel = (s: Row, ownerUserId: string | null, t: T) => (ownerUserId !== null && str(s["user_id"]) === ownerUserId && s["kind"] === "head" ? t("o4.ownerHead") : t(`o4.kind.${str(s["kind"])}` as MessageKey));

/** An Earnings share rule on one of the school's courses (its table is named by its real name on live). */
const onCourse = (r: Row) => r["kind"] === "sale" && /(^|[._])courses$/.test(str(r["applies_table"])) && str(r["applies_row"]) !== "";

/** Share rules in force on a day (D58): from on or before it, and not ended before it (Earnings' days, both kept). */
export const rulesInForce = (rules: Row[], today: string) =>
  rules.filter((r) => str(r["from_on"]).slice(0, 10) <= today && (r["to_on"] === null || r["to_on"] === undefined || str(r["to_on"]).slice(0, 10) >= today));

const dayBefore = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** A new share from today: the old rule ends yesterday, a new one starts, so what was paid stays explained (D58). */
export async function setShare(port: StaffPort, rule: Row, percent: string, t: T): Promise<Row> {
  const n = Number(percent);
  if (percent.trim() === "" || !Number.isFinite(n) || n < 0 || n > 100) throw new Error(t("o4.sharePercent"));
  const today = port.today();
  const next = await port.create(earningsTable("rules"), {
    payee_id: rule["payee_id"],
    kind: "sale",
    applies_table: rule["applies_table"],
    applies_row: rule["applies_row"],
    percent: n,
    base: rule["base"] ?? "net-less-fee",
    from_on: today,
  });
  await port.update(earningsTable("rules"), rule["id"], { to_on: dayBefore(today) });
  return next;
}

/** D50: the head approves an instructor's course (published) or sends it back (draft). */
export async function review(port: StaffPort, course: Row, approve: boolean, named: Row | null = null): Promise<Row> {
  const row = await port.update("courses", course["id"], { state: approve ? "published" : "draft" });
  if (approve) await sellWith(port, course, named);
  return row;
}

export interface HandOverPlan {
  courses: Row[];
  classes: Row[];
  /** Rows the receiver already holds (one per course or class): left with the one who hands over. */
  kept: Row[];
}
export function handOverPlan(d: InstructorsData, from: string, to: string): HandOverPlan {
  const has = (rows: Row[], key: string, id: unknown) => rows.some((r) => str(r["staff_id"]) === to && str(r[key]) === str(id));
  const courses = d.courseStaff.filter((r) => str(r["staff_id"]) === from);
  const classes = d.classStaff.filter((r) => str(r["staff_id"]) === from);
  return {
    courses: courses.filter((r) => !has(d.courseStaff, "course_id", r["course_id"])),
    classes: classes.filter((r) => !has(d.classStaff, "class_id", r["class_id"])),
    kept: [...courses.filter((r) => has(d.courseStaff, "course_id", r["course_id"])), ...classes.filter((r) => has(d.classStaff, "class_id", r["class_id"]))],
  };
}
export async function handOver(port: StaffPort, plan: HandOverPlan, to: string): Promise<void> {
  for (const r of plan.courses) await port.update("course_staff", r["id"], { staff_id: Number(to) });
  for (const r of plan.classes) await port.update("class_staff", r["id"], { staff_id: Number(to) });
}

/** A staff row from the owner (DT16-1); signing in is Adminium's invitation, with the role. */
export async function inviteStaff(port: StaffPort, v: { name: string; email: string; kind: string }, t: T): Promise<Row> {
  if (v.name.trim() === "") throw new Error(t("o4.needName"));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email.trim())) throw new Error(t("o4.needEmail"));
  return port.create("staff", { name: v.name.trim(), email: v.email.trim(), kind: v.kind, active: true });
}

export default function Instructors({ port, preload, dialog: startDialog = null }: ScreenProps & { preload?: InstructorsData; dialog?: "invite" | "handover" | "review" | null }) {
  const { t } = useI18n();
  const [d, setD] = useState<InstructorsData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"invite" | "handover" | "review" | "share" | null>(startDialog);
  const [focus, setFocus] = useState<Row | null>(null);
  const school = useStaff((st) => st.school);

  const load = () => {
    setError(null);
    loadInstructors(port)
      .then(setD)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("staffnav.instructors");
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;

  const me = port.me();
  const live = port.source === "live";
  // Whether each person has a second factor: Adminium's yes or no on their staff row (LA63), kept in step when they set
  // one up or take it off (LA68, Adminium 0.4.6); the sample's own.
  const factor = port.extra?.factor ?? null;
  const hasFactor = (s: Row): boolean | null =>
    live ? (s["has_second_factor"] === true || s["has_second_factor"] === 1 || s["has_second_factor"] === "1") : factor === null ? null : factor[str(s["user_id"])] === true;
  // The owner is the staff row that signs in as the person holding no app role but every right (the sample's Inês).
  const ownerUserId = live ? (me.role === "owner" ? me.id : null) : "ines";
  const staffName = (id: unknown) => str(byId(d.staff, id)?.["name"]);
  const active = d.staff.filter((s) => s["active"] !== false);

  const staffCard = (
    <Card
      title={t("o4.staff")}
      right={
        me.can("staff", "create") ? (
          <Btn kind="primary" small icon="user-plus" onClick={() => setDialog("invite")}>
            {t("o4.invite")}
          </Btn>
        ) : undefined
      }
    >
      <Table
        label={t("o4.staff")}
        cols={[t("o4.person"), t("o4.role"), t("o4.factor")]}
        rowKey={(i) => str(active[i]!["id"])}
        rows={active.map((s) => [
          <span className="row" style={{ gap: 8 }}>
            <Avatar name={str(s["name"])} size={26} />
            <b>{str(s["name"])}</b>
          </span>,
          roleLabel(s, ownerUserId, t),
          hasFactor(s) === null ? (
            <span className="tiny">—</span>
          ) : hasFactor(s) === true ? (
            <Chip tone="t-pos" icon="fingerprint">
              {t("o4.factorSet")}
            </Chip>
          ) : (
            <Chip tone="t-warn">{t("o4.factorNotSet")}</Chip>
          ),
        ])}
      />
      <p className="tiny">{t("o4.factorRule")}</p>
    </Card>
  );

  const queue = d.courses.filter((c) => c["state"] === "review");
  const reviewCard = (
    <Card title={t("o4.queue")} right={<Chip tone={queue.length > 0 ? "t-warn" : "t-n"}>{queue.length}</Chip>}>
      {queue.length === 0 ? <p className="tiny">{t("o4.queueEmpty")}</p> : null}
      {queue.map((c) => (
        <div key={str(c["id"])} className="row">
          <Icon name="mic" size={18} style={{ color: "var(--accent)" }} />
          <span className="grow">
            <b>{str(c["title"])}</b>
            {c["instructor_id"] !== null && c["instructor_id"] !== undefined ? ` · ${staffName(c["instructor_id"])}` : ""}
            <br />
            <span className="tiny">{t(c["published_at"] !== null && c["published_at"] !== undefined ? "o4.backToReview" : "o4.firstReview")}</span>
          </span>
          {me.can("courses", "update") ? (
            <Btn
              small
              onClick={() => {
                setFocus(c);
                setDialog("review");
              }}
            >
              {t("o4.review")}
            </Btn>
          ) : null}
        </div>
      ))}
    </Card>
  );

  const rules = rulesInForce(d.rules, port.today());
  const payeeName = (id: unknown) => str(byId(d.payees, id)?.["name"]);
  const changesShares = me.can(earningsTable("rules"), "create") && me.can(earningsTable("rules"), "update");
  const sharesCard = (
    <Card title={t("o4.shares")}>
      {rules.length === 0 ? <p className="tiny">{t("o4.sharesEmpty")}</p> : null}
      {rules.map((r) => (
        <div key={str(r["id"])} className="row">
          <p className="grow" style={{ margin: 0 }}>
            {t("o4.shareLine", { course: str(byId(d.courses, r["applies_row"])?.["title"]), who: payeeName(r["payee_id"]) })} <b className="m">{Number(r["percent"])}%</b> {t("o4.shareOf")}
          </p>
          {changesShares ? (
            <Btn
              kind="quiet"
              small
              onClick={() => {
                setFocus(r);
                setDialog("share");
              }}
            >
              {t("o4.change")}
            </Btn>
          ) : null}
        </div>
      ))}
      {rules.length > 0 && !changesShares ? <p className="tiny">{t("o6.byEarningsRole")}</p> : null}
    </Card>
  );

  const side = (
    <div className="col" style={{ gap: 16 }}>
      {reviewCard}
      {sharesCard}
      <Card title={t("o4.toTeach")}>{live ? <NotYet what={t("o4.toTeach")} /> : <p className="tiny">{t("o4.noneWaiting")}</p>}</Card>
      {me.can("class_staff", "update") && me.can("course_staff", "update") ? (
        <Card title={t("o4.handOver")}>
          <p className="tiny">{t("o4.handOverSub")}</p>
          <Btn small onClick={() => setDialog("handover")}>
            {t("o4.handOverBtn")}
          </Btn>
        </Card>
      ) : null}
    </div>
  );

  const close = () => {
    setDialog(null);
    setFocus(null);
  };
  return (
    <Page title={title} picker={<Picker label={t("o4.scope")} value="all" options={[{ key: "all", label: t("o4.all", { school }) }]} onPick={() => undefined} />}>
      <div className="s-cols r15">
        {staffCard}
        {side}
      </div>
      {dialog === "invite" ? <Invite port={port} onClose={close} onDone={(row) => setD({ ...d, staff: [...d.staff, row] })} /> : null}
      {dialog === "handover" ? <HandOver port={port} d={d} onClose={close} onDone={load} /> : null}
      {dialog === "review" && focus !== null ? (
        <ReviewDialog
          port={port}
          course={focus}
          who={staffName(focus["instructor_id"])}
          onClose={close}
          onDone={(row) => setD({ ...d, courses: d.courses.map((c) => (c["id"] === row["id"] ? { ...c, ...row } : c)) })}
        />
      ) : null}
      {dialog === "share" && focus !== null ? <ShareDialog port={port} rule={focus} course={str(byId(d.courses, focus["applies_row"])?.["title"])} who={payeeName(focus["payee_id"])} onClose={close} onDone={load} /> : null}
    </Page>
  );
}

function useRun() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await f();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const shown =
    problem === null ? null : (
      <Note tone="t-danger" icon="circle-alert">
        {problem}
      </Note>
    );
  return { busy, run, shown };
}

function Invite({ port, onClose, onDone }: { port: StaffPort; onClose: () => void; onDone: (r: Row) => void }) {
  const { t } = useI18n();
  const id = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [kind, setKind] = useState<string>("teacher");
  const [made, setMade] = useState<Row | null>(null);
  const { busy, run, shown } = useRun();
  if (made !== null)
    return (
      <Dialog title={t("o4.inviteTitle")} onClose={onClose} foot={<Btn onClick={onClose}>{t("o3.close")}</Btn>}>
        <Note tone="t-pos" icon="circle-check">
          {t("o4.madeLine", { name: str(made["name"]) })}
        </Note>
        <p className="tiny">{t("o4.signInLine", { name: str(made["name"]), role: t(`o4.kind.${kind}` as MessageKey) })}</p>
        <a className="btn btn-sm" href="/settings/team" target="_top">
          {t("o4.openTeam")}
        </a>
      </Dialog>
    );
  return (
    <Dialog
      title={t("o4.inviteTitle")}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("o3.cancel")}
          </Btn>
          <Btn
            kind="primary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const row = await inviteStaff(port, { name, email, kind }, t);
                onDone(row);
                setMade(row);
              })
            }
          >
            {t("o4.add")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-n`} label={t("o4.name")}>
        <input id={`${id}-n`} className="in" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field id={`${id}-e`} label={t("o3.newEmail")}>
        <input id={`${id}-e`} className="in" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field id={`${id}-k`} label={t("o4.worksAs")}>
        <select id={`${id}-k`} className="in" value={kind} onChange={(e) => setKind(e.target.value)}>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`o4.kind.${k}` as MessageKey)}
            </option>
          ))}
        </select>
      </Field>
      {shown}
    </Dialog>
  );
}

function ReviewDialog({ port, course, who, onClose, onDone }: { port: StaffPort; course: Row; who: string; onClose: () => void; onDone: (r: Row) => void }) {
  const { t, locale } = useI18n();
  const { busy, run, shown } = useRun();
  // The price that goes on sale with the approval, named before it; not known yet while it is read.
  const [named, setNamed] = useState<Row | null | undefined>(undefined);
  useEffect(() => {
    port.rows("offers").then(
      (offers) => setNamed(waitingOffer(offers, course)),
      () => setNamed(null),
    );
  }, [port, course]);
  const go = (approve: boolean) =>
    void run(async () => {
      const row = await review(port, course, approve, named ?? null);
      onDone(row);
      say(t(approve ? "o4.approved" : "o4.sentBack", { course: str(course["title"]) }), () => void port.update("courses", course["id"], { state: "review" }).then(onDone));
      onClose();
    });
  return (
    <Dialog
      title={t("o4.reviewTitle", { course: str(course["title"]) })}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" disabled={busy} onClick={() => go(false)}>
            {t("o4.sendBack")}
          </Btn>
          <Btn kind="primary" disabled={busy || named === undefined} onClick={() => go(true)}>
            {t("o4.approve")}
          </Btn>
        </>
      }
    >
      <p className="sub">{t("o4.reviewSub", { who })}</p>
      {named ? <p className="sub">{t("e2.goesOnSale", { price: fmtMoney(Number(named["price"]), port.currency(), locale) })}</p> : null}
      <a className="btn btn-sm" href={`/courses/${str(course["id"])}`} target="_blank" rel="noreferrer">
        {t("o4.openCourse")}
      </a>
      {shown}
    </Dialog>
  );
}

function ShareDialog({ port, rule, course, who, onClose, onDone }: { port: StaffPort; rule: Row; course: string; who: string; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [percent, setPercent] = useState(String(Number(rule["percent"])));
  const { busy, run, shown } = useRun();
  return (
    <Dialog
      title={t("o4.shareTitle", { course, who })}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("o3.cancel")}
          </Btn>
          <Btn
            kind="primary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await setShare(port, rule, percent, t);
                say(t("o4.shareSaved", { who }));
                onDone();
                onClose();
              })
            }
          >
            {t("o4.shareSave")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-p`} label={t("o4.sharePct")} hint={t("o4.shareHint")}>
        <input id={`${id}-p`} className="in m" inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value.replace(/[^\d.]/g, ""))} />
      </Field>
      {shown}
    </Dialog>
  );
}

function HandOver({ port, d, onClose, onDone }: { port: StaffPort; d: InstructorsData; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const teachers = d.staff.filter((s) => s["active"] !== false && ["teacher", "assistant", "instructor", "head"].includes(str(s["kind"])));
  const [from, setFrom] = useState(str(teachers.find((s) => d.classStaff.some((c) => c["staff_id"] === s["id"]))?.["id"]));
  const [to, setTo] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const { busy, run, shown } = useRun();
  const plan = to === "" || to === from ? null : handOverPlan(d, from, to);
  const name = (sid: string) => str(byId(d.staff, sid)?.["name"]);
  const label = (r: Row) => (r["class_id"] !== undefined ? str(byId(d.classes, r["class_id"])?.["name"]) : str(byId(d.courses, r["course_id"])?.["title"]));
  return (
    <Dialog
      title={t("o4.handOverTitle")}
      onClose={onClose}
      foot={
        step === 1 ? (
          <>
            <Btn kind="quiet" onClick={onClose}>
              {t("o3.cancel")}
            </Btn>
            <Btn kind="primary" disabled={plan === null || plan.courses.length + plan.classes.length === 0} onClick={() => setStep(2)}>
              {t("o4.next")}
            </Btn>
          </>
        ) : (
          <>
            <Btn kind="quiet" onClick={() => setStep(1)}>
              {t("o4.back")}
            </Btn>
            <Btn
              kind="primary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await handOver(port, plan!, to);
                  say(t("o4.handedOver", { from: name(from), to: name(to) }));
                  onDone();
                  onClose();
                })
              }
            >
              {t("o4.handOverDo")}
            </Btn>
          </>
        )
      }
    >
      {step === 1 ? (
        <>
          <Field id={`${id}-f`} label={t("o4.from")}>
            <select id={`${id}-f`} className="in" value={from} onChange={(e) => setFrom(e.target.value)}>
              {teachers.map((s) => (
                <option key={str(s["id"])} value={str(s["id"])}>
                  {str(s["name"])}
                </option>
              ))}
            </select>
          </Field>
          <Field id={`${id}-t`} label={t("o4.to")}>
            <select id={`${id}-t`} className="in" value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">{t("o4.pick")}</option>
              {teachers
                .filter((s) => str(s["id"]) !== from)
                .map((s) => (
                  <option key={str(s["id"])} value={str(s["id"])}>
                    {str(s["name"])}
                  </option>
                ))}
            </select>
          </Field>
          {plan !== null && plan.courses.length + plan.classes.length === 0 ? <p className="tiny">{t("o4.nothingToMove", { name: name(from) })}</p> : null}
        </>
      ) : (
        <>
          <p>{t("o4.moves", { from: name(from), to: name(to) })}</p>
          <ul className="tiny" style={{ margin: 0, paddingInlineStart: 18 }}>
            {[...plan!.classes, ...plan!.courses].map((r) => (
              <li key={`${r["class_id"] !== undefined ? "c" : "k"}${str(r["id"])}`}>{label(r)}</li>
            ))}
          </ul>
          {plan!.kept.length > 0 ? <p className="tiny">{t("o4.kept", { to: name(to), from: name(from), list: plan!.kept.map(label).join(", ") })}</p> : null}
          <Note>{t("o4.followers")}</Note>
        </>
      )}
      {shown}
    </Dialog>
  );
}

