/**
 * E2 Courses (teachers, open-teaching instructors, the head, the owner; comp P3 E2 (+1024) and E2s,
 * `designs/plan-92/build/p3.mjs:30–47`). The person's courses with their kind, status and price; new, copy, publish or
 * send for review; a course's tabs: Details (with the FernUSG switch on a German school), Ways in (kind, price, once or
 * in parts, membership plans and credits, the refund rule, the minimum age), Outline (E3), Certificates (T18's panel)
 * and Export and import (T18's panel). The rule is `lib/courses.ts`. Map: `workplan/92-t15a/2-courses.md`.
 */
import { useEffect, useId, useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { planImport } from "../../lib/course-io/format.ts";
import {
  awaitsReopen,
  DETAIL_FIELDS,
  detailsPatch,
  isGerman,
  offerOf,
  PARTS,
  plansFor,
  priceOf,
  priceValue,
  sellWith,
  stateMoves,
  STATUS_TONE,
  waitingOffer,
  waysFormOf,
  waysWrites,
  WRITES,
  type DetailField,
  type Status,
  type WaysForm,
} from "../../lib/courses.ts";
import { ownCourses } from "../../lib/today.ts";
import { writeImport } from "../../lib/course-io/format.ts";
import { nowOf } from "../../staff/clock.ts";
import { fmtMoney } from "../../staff/format.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { STAFF_ICONS, type StaffIconName } from "../../staff/icons.ts";
import { Btn, Card, Chip, Dialog, Failed, Field, Icon, IconBtn, Loading, Mono, Note, Table, Tabs, type Tone } from "../../staff/parts.tsx";
import { Check, Radio } from "../../staff/picks.tsx";
import type { Row, StaffMe, StaffPort } from "../../staff/port.ts";
import { goStaff, say, useStaff } from "../../staff/state.ts";
import { CertificateSettings } from "./Certificates.tsx";
import { courseZip, CourseIO, loadCourseSource } from "./CourseIO.tsx";

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const same = (a: unknown, b: unknown) => str(a) === str(b) && str(a) !== "";

export interface CoursesData {
  settings: Row | null;
  courses: Row[];
  staff: Row[];
  courseStaff: Row[];
  classStaff: Row[];
  classes: Row[];
  /** Null for a role that reads no offers (an open-teaching instructor). */
  offers: Row[] | null;
  plans: Row[];
  planCourses: Row[];
}

export async function loadCourses(port: StaffPort): Promise<CoursesData> {
  const me = port.me();
  const read = (ref: string) => (me.can(ref, "read") ? port.rows(ref) : Promise.resolve([] as Row[]));
  const [settings, courses, staff, courseStaff, classStaff, classes, offers, plans, planCourses] = await Promise.all([
    read("settings"),
    read("courses"),
    read("staff"),
    read("course_staff"),
    read("class_staff"),
    read("classes"),
    me.can("offers", "read") ? port.rows("offers") : Promise.resolve(null),
    read("membership_plans"),
    read("plan_courses"),
  ]);
  return { settings: settings![0] ?? null, courses: courses!, staff: staff!, courseStaff: courseStaff!, classStaff: classStaff!, classes: classes!, offers, plans: plans!, planCourses: planCourses! };
}

/** The person's courses, by title: a teacher's and an instructor's own, every course for the head and the owner. */
export function coursesFor(d: CoursesData, me: StaffMe): Row[] {
  return ownCourses(d, { id: me.id, role: me.role }).slice().sort((a, b) => str(a["title"]).localeCompare(str(b["title"])));
}

/** New course (the head, the owner): a draft made by the school. */
export async function newCourse(port: StaffPort, title: string, kind: string): Promise<Row> {
  const name = title.trim();
  if (name === "") throw new Error("A course needs a title.");
  return port.create("courses", { title: name.slice(0, 140), kind, state: "draft", owner: "school", open: false, free_signup: false });
}

/** Copy a course (who may make a course): its outline, lessons, files, prerequisites, rubrics and work, as a new draft. No students, no answers, no offers. */
export async function copyCourse(port: StaffPort, courseId: unknown, at: string, t: T): Promise<Row> {
  const src = await loadCourseSource(port, courseId);
  const plan = planImport(await courseZip(port, src, at));
  if (typeof plan === "string") throw new Error(t(`io.p.${plan}`));
  return writeImport(port, plan, t("e2.copySuffix"));
}

/** Publish (the head, the owner) or send for review (a teacher's or an instructor's draft). */
export async function moveCourse(port: StaffPort, course: Row, to: "published" | "review", named: Row | null = null): Promise<Row> {
  const row = await port.update("courses", course["id"], { state: to });
  if (to === "published") await sellWith(port, course, named);
  return row;
}

/** Save the Details: only what the role writes; an instructor's edit of an approved course goes back to review (D50). */
export async function saveDetails(port: StaffPort, course: Row, form: Partial<Record<DetailField, unknown>>): Promise<Row | null> {
  const patch = detailsPatch(port.me().role, course, form);
  if (Object.keys(patch).length === 0) return null;
  return port.update("courses", course["id"], patch);
}

/** Whether the course's offer is still the draft it began as, priced or not: a live course's next save puts it on sale. */
const waitsToSell = (offers: Row[] | null, course: Row): boolean => offers !== null && waitingOffer(offers.map((o) => ({ ...o, price: 1 })), course) !== null;

/** Save the ways in (the head, the owner): the course's kind and credit, its offer, and the collection plans it sits in. */
export async function saveWays(port: StaffPort, d: CoursesData, course: Row, form: WaysForm, t: T): Promise<void> {
  const offer = d.offers === null ? null : offerOf(d.offers, course);
  const w = waysWrites(course, offer, d.planCourses, form, course["state"] === "published" && waitsToSell(d.offers, course));
  if (w === "price") throw new Error(t("e2.priceProblem"));
  if (Object.keys(w.course).length > 0) await port.update("courses", course["id"], w.course);
  if (w.offer !== null) {
    if ("create" in w.offer) await port.create("offers", w.offer.create);
    else await port.update("offers", offer!["id"], w.offer.update);
  }
  for (const p of w.addPlans) await port.create("plan_courses", { plan_id: Number(p), course_id: course["id"] });
  for (const p of w.removePlans) {
    const row = d.planCourses.find((x) => same(x["plan_id"], p) && same(x["course_id"], course["id"]));
    if (row !== undefined) await port.remove("plan_courses", row["id"]);
  }
}

const KIND_CHIP: Record<string, { tone: Tone; icon: StaffIconName; key: "e2.k.recorded" | "e2.k.open" | "e2.k.live_online" | "e2.k.in_person" | "e2.k.mixed" }> = {
  recorded: { tone: "t-n", icon: "circle-play", key: "e2.k.recorded" },
  open: { tone: "t-pos", icon: "lock-open", key: "e2.k.open" },
  live_online: { tone: "t-info", icon: "video", key: "e2.k.live_online" },
  in_person: { tone: "t-acc", icon: "map-pin", key: "e2.k.in_person" },
  mixed: { tone: "t-info", icon: "layers", key: "e2.k.mixed" },
};
const KINDS = ["recorded", "live_online", "in_person", "mixed"] as const;

/** A course's own icon (`courses.icon`, a Lucide name), when the staff side draws it; a book otherwise. */
export const courseIcon = (c: Row): StaffIconName => (str(c["icon"]) in STAFF_ICONS ? (str(c["icon"]) as StaffIconName) : "book-open");

export function KindChip({ course }: { course: Row }) {
  const { t } = useI18n();
  const k = KIND_CHIP[course["open"] === true ? "open" : str(course["kind"])] ?? KIND_CHIP["recorded"]!;
  return (
    <Chip tone={k.tone} icon={k.icon}>
      {t(k.key)}
    </Chip>
  );
}

type Tab = "details" | "ways" | "outline" | "certificates" | "io";

export default function Courses({ port, preload, tab: startTab = "ways", dialog: startDialog = null }: ScreenProps & { preload?: CoursesData; tab?: Tab; dialog?: "new" | null }) {
  const { t, locale } = useI18n();
  const rest = useStaff((s) => s.rest);
  const [d, setD] = useState<CoursesData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(rest);
  const [tab, setTab] = useState<Tab>(startTab);
  const [dialog, setDialog] = useState<"new" | null>(startDialog);
  const [busy, setBusy] = useState(false);
  /** The course whose publishing waits for a yes, its price named. */
  const [asking, setAsking] = useState<Row | null>(null);
  const me = port.me();
  const load = () => {
    setError(null);
    loadCourses(port)
      .then(setD)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
  }, [port]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (rest !== null) setPicked(rest);
  }, [rest]);

  if (error !== null) return <Page title={t("e2.title")}><Failed message={error} onRetry={load} /></Page>;
  if (d === null) return <Page title={t("e2.title")}><Loading /></Page>;

  const list = coursesFor(d, me);
  const waiting = asking === null ? null : waitingOffer(d.offers ?? [], asking);
  const course = list.find((c) => same(c["id"], picked)) ?? list[0] ?? null;
  const mayMake = me.can("courses", "create");
  const act = (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    work()
      .then(() => {
        say(done);
        load();
      })
      .catch((e: unknown) => say(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  const publish = (c: Row, named: Row | null) => act(() => moveCourse(port, c, "published", named), t("e2.published", { course: str(c["title"]) }));
  const pick = (c: Row) => {
    setPicked(str(c["id"]));
    goStaff("courses", str(c["id"]));
  };

  const rows = list.map((c) => {
    const price = priceOf(d.offers, c);
    const moves = stateMoves(me.role, c);
    const status = (str(c["state"]) || "draft") as Status;
    return [
      <button type="button" className="linklike row" style={{ gap: 6, display: "inline-flex" }} aria-current={course !== null && same(course["id"], c["id"]) ? "true" : undefined} onClick={() => pick(c)}>
        <Icon name={courseIcon(c)} size={17} style={{ color: "var(--accent)" }} />
        <b>{str(c["title"])}</b>
      </button>,
      <KindChip course={c} />,
      <Chip tone={STATUS_TONE[status]}>{t(`e2.s.${status}`)}</Chip>,
      <Mono>{price === null ? "—" : price === "free" ? t("e2.free") : fmtMoney(price.amount, port.currency(), locale)}</Mono>,
      moves.includes("publish") && status === "draft" ? (
        <Btn kind="primary" small disabled={busy} onClick={() => (waitingOffer(d.offers ?? [], c) === null ? publish(c, null) : setAsking(c))}>
          {t("e2.publish")}
        </Btn>
      ) : moves.includes("review") ? (
        <Btn kind={status === "published" ? "quiet" : "primary"} small icon="send" disabled={busy} onClick={() => act(() => moveCourse(port, c, "review"), t("e2.sent", { course: str(c["title"]) }))}>
          {t("e2.sendReview")}
        </Btn>
      ) : (
        <span className="row" style={{ gap: 4 }}>
          {mayMake ? <IconBtn icon="copy" label={t("e2.copy", { course: str(c["title"]) })} kind="quiet" className="btn btn-q btn-sm" disabled={busy} onClick={() => act(() => copyCourse(port, c["id"], nowOf(port), t), t("e2.copied", { course: str(c["title"]) }))} /> : null}
          <IconBtn icon="ellipsis" label={t("e2.more", { course: str(c["title"]) })} kind="quiet" className="btn btn-q btn-sm" onClick={() => pick(c)} />
        </span>
      ),
    ];
  });

  const listCard = (
    <Card>
      {list.length === 0 ? <p className="tiny">{t("e2.none")}</p> : <Table label={t("e2.title")} cols={[t("e2.c.course"), t("e2.c.kind"), t("e2.c.status"), t("e2.c.price"), ""]} rows={rows} rowKey={(i) => str(list[i]!["id"])} />}
    </Card>
  );

  const tabs: { key: Tab; label: string }[] = [
    { key: "details", label: t("e2.t.details") },
    ...(d.offers !== null ? [{ key: "ways" as const, label: t("e2.t.ways") }] : []),
    { key: "outline", label: t("e2.t.outline") },
    ...(me.can("certificates", "read") ? [{ key: "certificates" as const, label: t("e2.t.certificates") }] : []),
    { key: "io", label: t("e2.t.io") },
  ];
  const shown: Tab = tabs.some((x) => x.key === tab) ? tab : "details";

  const courseCard =
    course === null ? null : (
      <Card title={str(course["title"])} right={course["state"] === "review" ? <Chip tone="t-warn">{t("e2.s.review")}</Chip> : undefined}>
        {course["state"] === "review" && course["published_at"] !== null && course["published_at"] !== undefined && me.role === "instructor" ? (
          <Note tone="t-warn" icon="history">
            <b>{t("e2.backToReview")}</b> {t("e2.backToReviewSub")}
          </Note>
        ) : null}
        <Tabs
          label={t("e2.tabs")}
          selected={shown}
          tabs={tabs}
          onSelect={(k) => {
            if (k === "outline") goStaff("outline", str(course["id"]));
            else setTab(k);
          }}
        />
        {shown === "details" ? <Details key={str(course["id"])} port={port} d={d} course={course} onSaved={load} /> : null}
        {shown === "ways" ? <Ways key={str(course["id"])} port={port} d={d} course={course} onSaved={load} /> : null}
        {shown === "certificates" ? <CertificateSettings port={port} course={course} onSaved={load} withOn /> : null}
        {shown === "io" ? <CourseIO port={port} courseId={course["id"]} /> : null}
      </Card>
    );

  return (
    <Page
      title={t("e2.title")}
      picker={<Picker label={t("e2.picker")} value="all" options={[{ key: "all", label: t("e2.all") }]} onPick={() => undefined} />}
      actions={
        mayMake ? (
          <Btn kind="primary" small icon="plus" onClick={() => setDialog("new")}>
            {t("e2.new")}
          </Btn>
        ) : undefined
      }
    >
      <div className="s-cols even">
        {listCard}
        {courseCard}
      </div>
      {dialog === "new" ? (
        <NewCourse
          port={port}
          onClose={() => setDialog(null)}
          onMade={(row) => {
            setDialog(null);
            setPicked(str(row["id"]));
            setTab("details");
            say(t("e2.made", { course: str(row["title"]) }));
            load();
          }}
        />
      ) : null}
      {asking !== null && waiting !== null ? (
        <Dialog
          title={str(asking["title"])}
          onClose={() => setAsking(null)}
          foot={
            <>
              <Btn kind="quiet" onClick={() => setAsking(null)}>
                {t("staff.cancel")}
              </Btn>
              <Btn
                kind="primary"
                onClick={() => {
                  setAsking(null);
                  publish(asking, waiting);
                }}
              >
                {t("e2.publish")}
              </Btn>
            </>
          }
        >
          <p className="sub">{t("e2.goesOnSale", { price: fmtMoney(Number(waiting["price"]), port.currency(), locale) })}</p>
        </Dialog>
      ) : null}
    </Page>
  );
}

function NewCourse({ port, onClose, onMade }: { port: StaffPort; onClose: () => void; onMade: (row: Row) => void }) {
  const { t } = useI18n();
  const id = useId();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<string>("recorded");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title={t("e2.new")}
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
              newCourse(port, title, kind)
                .then(onMade)
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("e2.make")}
          </Btn>
        </>
      }
    >
      <p className="sub">{t("e2.newSub")}</p>
      <Field id={`${id}-t`} label={t("e2.f.title")}>
        <input id={`${id}-t`} className="in" maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <KindSelect id={`${id}-k`} value={kind} onChange={setKind} />
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}

function KindSelect({ id, value, onChange, disabled = false }: { id: string; value: string; onChange: (k: string) => void; disabled?: boolean }) {
  const { t } = useI18n();
  return (
    <Field id={id} label={t("e2.f.kind")}>
      <select id={id} className="in" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {KINDS.map((k) => (
          <option key={k} value={k}>
            {t(`e2.k.${k}`)}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** A lock line for a role that reads a part and may not change it (the comps' "Office and finance only" chip). */
function Locked({ children }: { children: ReactNode }) {
  return (
    <div className="row">
      <Chip icon="lock">{children}</Chip>
    </div>
  );
}

function Details({ port, d, course, onSaved }: { port: StaffPort; d: CoursesData; course: Row; onSaved: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const me = port.me();
  const reopen = awaitsReopen(me.role, course);
  const may = new Set(me.role === null || reopen ? [] : WRITES[me.role]);
  const [v, setV] = useState<Record<DetailField, unknown>>(() => Object.fromEntries(DETAIL_FIELDS.map((f) => [f, course[f] ?? (f === "self_study" || f === "waiting_list_on" || f === "reviews_on" || f === "records_sessions" ? false : "")])) as Record<DetailField, unknown>);
  const [busy, setBusy] = useState(false);
  const text = (f: DetailField, max: number) => (
    <Field id={`${id}-${f}`} label={t(`e2.f.${f}` as "e2.f.title")}>
      <input id={`${id}-${f}`} className="in" maxLength={max} value={str(v[f])} disabled={!may.has(f)} onChange={(e) => setV({ ...v, [f]: e.target.value })} />
    </Field>
  );
  const flag = (f: DetailField, sub?: string) => <Check checked={v[f] === true} disabled={!may.has(f)} onChange={(on) => setV({ ...v, [f]: on })} label={t(`e2.f.${f}` as "e2.f.title")} {...(sub === undefined ? {} : { sub })} />;
  const save = () => {
    const form: Partial<Record<DetailField, unknown>> = { ...v, places: str(v["places"]).trim() === "" ? null : Number(v["places"]) };
    setBusy(true);
    saveDetails(port, course, form)
      .then((row) => {
        say(row === null ? t("e2.nothingChanged") : t("e2.saved"));
        onSaved();
      })
      .catch((e: unknown) => say(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  return (
    <>
      {reopen ? (
        <Note tone="t-info" icon="lock">
          {t("e2.awaitsReopen")}
        </Note>
      ) : null}
      {text("title", 140)}
      <div className="s-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        {text("subtitle", 200)}
        {text("level", 20)}
      </div>
      {text("subject", 60)}
      <Field id={`${id}-description`} label={t("e2.f.description")} hint={t("e2.mdHint")}>
        <textarea id={`${id}-description`} className="in m" style={{ minHeight: 110, fontSize: 12.5 }} value={str(v["description"])} disabled={!may.has("description")} onChange={(e) => setV({ ...v, description: e.target.value })} />
      </Field>
      {me.role !== "instructor" ? (
        <>
          <Field id={`${id}-places`} label={t("e2.f.places")}>
            <input id={`${id}-places`} className="in m" inputMode="numeric" value={str(v["places"])} disabled={!may.has("places")} onChange={(e) => setV({ ...v, places: e.target.value.replace(/\D/g, "") })} />
          </Field>
          {flag("waiting_list_on")}
          {flag("reviews_on")}
          {flag("records_sessions", t("e2.recordedSub"))}
        </>
      ) : null}
      {isGerman(d.settings) ? (
        <div className="col" style={{ gap: 8 }}>
          <h3 className="h3">{t("e2.fern")}</h3>
          {flag("self_study", t("e2.fernSub"))}
          <Note tone="t-info" icon="scale">
            {t("e2.fernNote")}
          </Note>
        </div>
      ) : null}
      {may.size > 0 ? (
        <div className="row">
          <Btn kind="primary" small disabled={busy} onClick={save}>
            {t("e2.save")}
          </Btn>
          {me.role === "instructor" && course["state"] === "review" ? <span className="tiny">{t("e2.instructorSaves")}</span> : null}
        </div>
      ) : null}
    </>
  );
}

function Ways({ port, d, course, onSaved }: { port: StaffPort; d: CoursesData; course: Row; onSaved: () => void }) {
  const { t, locale } = useI18n();
  const id = useId();
  const me = port.me();
  const offer = d.offers === null ? null : offerOf(d.offers, course);
  const [v, setV] = useState<WaysForm>(() => waysFormOf(course, offer, d.planCourses));
  const [busy, setBusy] = useState(false);
  const may = me.can("offers", "update") && me.can("plan_courses", "create");
  const { collections, credits } = plansFor(d.plans);
  const linked = collections.filter((p) => v.plans.includes(str(p["id"])));
  const unlinked = collections.filter((p) => !v.plans.includes(str(p["id"])));
  const vat = Number(d.settings?.["vat_rate"] ?? 0);
  const incl = d.settings?.["prices_include_vat"] !== false;
  const perPlan = (p: Row) => t("e2.perPeriod", { price: fmtMoney(Number(p["price"]), port.currency(), locale), period: t(`e2.per.${str(p["period"]) || "month"}` as "e2.per.month") });
  const planBox = (p: Row) => (
    <Check
      key={str(p["id"])}
      checked={v.plans.includes(str(p["id"]))}
      disabled={!may}
      onChange={(on) => setV({ ...v, plans: on ? [...v.plans, str(p["id"])] : v.plans.filter((x) => x !== str(p["id"])) })}
      label={str(p["name"])}
      {...(v.plans.includes(str(p["id"])) ? { sub: perPlan(p) } : {})}
    />
  );
  const typed = priceValue(v.price) ?? 0;
  const selling = typed > 0 && course["state"] === "published" && (offer === null || waitsToSell(d.offers, course));
  const save = () => {
    setBusy(true);
    saveWays(port, d, course, v, t)
      .then(() => {
        say(t("e2.waysSaved"));
        onSaved();
      })
      .catch((e: unknown) => say(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  return (
    <>
      {!may ? <Locked>{t("e2.waysLocked")}</Locked> : null}
      <div className="s-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <KindSelect id={`${id}-k`} value={v.kind} disabled={!may} onChange={(kind) => setV({ ...v, kind })} />
        <Field id={`${id}-p`} label={incl ? t("e2.f.priceIncl") : t("e2.f.price")} hint={incl ? t("e2.vatIncl", { currency: port.currency(), vat }) : t("e2.vatExcl", { currency: port.currency(), vat })}>
          <input id={`${id}-p`} className="in m" inputMode="decimal" value={v.price} disabled={!may} onChange={(e) => setV({ ...v, price: e.target.value })} aria-describedby={`${id}-p-h`} />
        </Field>
      </div>
      <fieldset className="col" style={{ border: "none", padding: 0, margin: 0, gap: 8 }}>
        <legend className="lbl" style={{ marginBottom: 6 }}>
          {t("e2.paid")}
        </legend>
        <Radio name={`${id}-pay`} checked={!v.parts} disabled={!may} onChange={() => setV({ ...v, parts: false })} label={t("e2.once")} />
        <Radio name={`${id}-pay`} checked={v.parts} disabled={!may} onChange={() => setV({ ...v, parts: true })} label={t("e2.inParts")} sub={t("e2.inPartsSub", { n: PARTS })} />
      </fieldset>
      {me.can("membership_plans", "read") ? (
      <div className="col" style={{ gap: 8 }}>
        <span className="lbl">{t("e2.plans")}</span>
        {linked.map(planBox)}
        {credits.slice(0, 1).map((p) => (
          <Check key={`credit-${str(p["id"])}`} checked={v.credit} disabled={!may} onChange={(on) => setV({ ...v, credit: on })} label={t("e2.credit", { plan: str(p["name"]) })} />
        ))}
        {unlinked.map(planBox)}
        {collections.length + credits.length === 0 ? <p className="tiny">{t("e2.noPlans")}</p> : null}
      </div>
      ) : null}
      <Field id={`${id}-r`} label={t("e2.f.refund")} hint={t("e2.refundHint")}>
        <select id={`${id}-r`} className="in" value={v.refund} disabled={!may} onChange={(e) => setV({ ...v, refund: e.target.value })} aria-describedby={`${id}-r-h`}>
          <option value="law">{t("e2.refund.law")}</option>
          <option value="d30">{t("e2.refund.d30")}</option>
        </select>
      </Field>
      <p className="tiny">
        {t("e2.minAge")} <Mono>{str(d.settings?.["minimum_age"] ?? "")}</Mono>. {t("e2.minAgeWhere")}
      </p>
      {may ? (
        <div className="row">
          <Btn kind="primary" small disabled={busy} onClick={save}>
            {t("e2.save")}
          </Btn>
          {selling ? <span className="tiny">{t("e2.saveSells", { price: fmtMoney(typed, port.currency(), locale) })}</span> : null}
        </div>
      ) : null}
    </>
  );
}
