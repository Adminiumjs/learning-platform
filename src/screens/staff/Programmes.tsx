/**
 * O1 Programmes (the office, the head, the owner; comp P4 O1 and its close-the-year states, `designs/plan-92/build/
 * p4.mjs:16–27`). Tracks (terms in a row) and school years with their classes and fees; bundles; a new programme; and
 * closing a year: each student's move in two steps, refused while the class's report cards are drafts. Map:
 * `workplan/92-t16/10-o1.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { Page, Picker } from "../../staff/Frame.tsx";
import { fmtDay, fmtMoney } from "../../staff/format.ts";
import { Btn, Card, Chip, Dialog, Failed, Field, Icon, Loading, Mono, Note, Table } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { goStaff, say, useStaff } from "../../staff/state.ts";
import { BundleDialog } from "./Bundles.tsx";

export interface ProgrammesData {
  programmes: Row[];
  programmeCourses: Row[];
  years: Row[];
  courses: Row[];
  classes: Row[];
  terms: Row[];
  courseStaff: Row[];
  staff: Row[];
  offers: Row[];
  offerCourses: Row[];
  members: Row[];
  people: Row[];
  reportCards: Row[];
}

const REFS = ["programmes", "programme_courses", "year_levels", "courses", "classes", "terms", "course_staff", "staff", "offers", "offer_courses", "class_members", "people", "report_cards"] as const;
export async function loadProgrammes(port: StaffPort): Promise<ProgrammesData> {
  const school = port.modules().school;
  const all = await Promise.all(REFS.map((r) => (!school && ["year_levels", "class_members", "report_cards"].includes(r) ? Promise.resolve([]) : port.rows(r))));
  const [programmes, programmeCourses, years, courses, classes, terms, courseStaff, staff, offers, offerCourses, members, people, reportCards] = all as Row[][];
  return { programmes: programmes!, programmeCourses: programmeCourses!, years: years!, courses: courses!, classes: classes!, terms: terms!, courseStaff: courseStaff!, staff: staff!, offers: offers!, offerCourses: offerCourses!, members: members!, people: people!, reportCards: reportCards! };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const byId = (rows: Row[], id: unknown) => rows.find((r) => str(r["id"]) === str(id));

export const teachersOf = (d: ProgrammesData, courseId: unknown) =>
  d.courseStaff
    .filter((cs) => str(cs["course_id"]) === str(courseId) && cs["role"] !== "assistant")
    .map((cs) => str(byId(d.staff, cs["staff_id"])?.["name"]))
    .filter((x) => x !== "");
export const priceOf = (d: ProgrammesData, courseId: unknown) => d.offers.find((o) => str(o["course_id"]) === str(courseId) && o["bundle"] !== true && o["state"] !== "ended")?.["price"] ?? null;
/** A class's students now: members who haven't left. */
export const studentsOf = (d: ProgrammesData, classId: unknown) => d.members.filter((m) => str(m["class_id"]) === str(classId) && (m["left_on"] === null || m["left_on"] === undefined));

export type Move = "promoted" | "repeats" | "left";
export interface ClosePlan {
  cls: Row;
  year: Row;
  next: Row | null;
  /** The drafts that refuse it: report cards of this class not yet published. */
  drafts: Row[];
  students: Row[];
}
export function closePlan(d: ProgrammesData, classId: string): ClosePlan | null {
  const cls = byId(d.classes, classId);
  const year = cls === undefined ? undefined : byId(d.years, cls["year_level_id"]);
  if (cls === undefined || year === undefined) return null;
  const next = d.years.filter((y) => str(y["programme_id"]) === str(year["programme_id"]) && Number(y["position"]) > Number(year["position"])).sort((a, b) => Number(a["position"]) - Number(b["position"]))[0] ?? null;
  return { cls, year, next, drafts: d.reportCards.filter((r) => str(r["class_id"]) === classId && r["state"] === "draft"), students: studentsOf(d, classId) };
}

/** Close the year for one class (two steps; the second writes): a move per student, and they leave this year's class. */
export async function closeYear(port: StaffPort, d: ProgrammesData, plan: ClosePlan, moves: Record<string, Move>, t: T): Promise<{ promoted: number; repeats: number; left: number }> {
  if (plan.drafts.length > 0) throw new Error(t("o1.draftsFirst", { cls: str(plan.cls["name"]), n: plan.drafts.length }));
  const term = byId(d.terms, plan.cls["term_id"]);
  const schoolYear = str(term?.["school_year"]);
  const today = port.today();
  const count = { promoted: 0, repeats: 0, left: 0 };
  for (const m of plan.students) {
    const move = moves[str(m["person_id"])] ?? (plan.next === null ? "left" : "promoted");
    if (move === "promoted" && plan.next === null) throw new Error(t("o1.noNextYear", { year: str(plan.year["name"]) }));
    await port.create("year_moves", { person_id: m["person_id"], from_year_id: plan.year["id"], to_year_id: move === "promoted" ? plan.next!["id"] : move === "repeats" ? plan.year["id"] : null, school_year: schoolYear, kind: move, decided_by: port.me().id });
    await port.update("class_members", m["id"], { left_on: today });
    count[move] += 1;
  }
  return count;
}

export async function newProgramme(port: StaffPort, v: { title: string; kind: string; description: string }, t: T): Promise<Row> {
  if (v.title.trim() === "") throw new Error(t("o1.needTitle"));
  return port.create("programmes", { title: v.title.trim(), kind: v.kind, description: v.description.trim() === "" ? null : v.description.trim(), state: "draft" });
}

export default function Programmes({ port, preload, close: startClose = null, bundle: startBundle }: ScreenProps & { preload?: ProgrammesData; close?: string | null; bundle?: Row | null }) {
  const { t } = useI18n();
  const [d, setD] = useState<ProgrammesData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState<string | null>(startClose);
  const [adding, setAdding] = useState(false);
  // T18: the bundle being changed (null: a new one).
  const [bundle, setBundle] = useState<Row | null | undefined>(startBundle);
  const [year, setYear] = useState<string | null>(null);
  const school = useStaff((s) => s.school);

  const load = () => {
    setError(null);
    loadProgrammes(port)
      .then(setD)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("nav.programmes");
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;

  const me = port.me();
  const zone = port.zone();
  const money = (n: unknown) => (n === null || n === undefined ? "—" : <Mono>{fmtMoney(Number(n), port.currency())}</Mono>);
  const schoolYears = [...new Set(d.terms.map((x) => str(x["school_year"])).filter((x) => x !== ""))].sort();
  const today = port.today();
  const currentYear = year ?? str(d.terms.find((x) => str(x["starts_on"]) <= today && today <= str(x["ends_on"]))?.["school_year"] ?? schoolYears.at(-1) ?? "");
  const classesOf = (courseId: unknown) => d.classes.filter((c) => str(c["course_id"]) === str(courseId) && str(byId(d.terms, c["term_id"])?.["school_year"]) === currentYear);

  const card = (p: Row) => {
    const pcs = d.programmeCourses.filter((pc) => str(pc["programme_id"]) === str(p["id"])).sort((a, b) => Number(a["position"]) - Number(b["position"]));
    if (p["kind"] === "years") {
      const years = d.years.filter((y) => str(y["programme_id"]) === str(p["id"])).sort((a, b) => Number(a["position"]) - Number(b["position"]));
      const closable = years.flatMap((y) => d.classes.filter((c) => str(c["year_level_id"]) === str(y["id"]) && str(byId(d.terms, c["term_id"])?.["school_year"]) === currentYear));
      return (
        <Card key={str(p["id"])} title={str(p["title"])} right={<Chip tone="t-acc" icon="school">{t("o1.schoolYears")}</Chip>}>
          <Table
            label={t("o1.years")}
            cols={[t("o1.year"), t("o1.curriculum"), t("o1.class"), t("o1.feePerTerm")]}
            rowKey={(i) => str(years[i]!["id"])}
            rows={years.map((y) => {
              const courses = pcs.filter((pc) => str(pc["year_level_id"]) === str(y["id"])).map((pc) => pc["course_id"]);
              const classes = d.classes.filter((c) => str(c["year_level_id"]) === str(y["id"]) && str(byId(d.terms, c["term_id"])?.["school_year"]) === currentYear);
              const cls = classes[0];
              return [
                str(y["name"]),
                str(y["curriculum"]) || "—",
                cls === undefined
                  ? "—"
                  : `${str(byId(d.courses, cls["course_id"])?.["title"] ?? cls["name"])} · ${teachersOf(d, cls["course_id"] ?? courses[0]).join(", ")} · ${studentsOf(d, cls["id"]).length}`,
                money(y["term_fee"]),
              ];
            })}
          />
          {me.can("year_moves", "create") && closable.length > 0 ? (
            <Btn small icon="calendar-check" onClick={() => setClosing(str(closable[0]!["id"]))}>
              {t("o1.closeYear")}
            </Btn>
          ) : null}
        </Card>
      );
    }
    return (
      <Card key={str(p["id"])} title={str(p["title"])} right={<Chip tone="t-acc" icon="layers">{t(pcs.length === 1 ? "o1.track1" : "o1.trackN", { n: pcs.length })}</Chip>}>
        <Table
          label={t("o1.terms")}
          cols={[t("o1.term"), t("o1.dates"), t("o1.course"), t("o1.teachers"), t("o1.price")]}
          rowKey={(i) => str(pcs[i]!["id"])}
          rows={pcs.map((pc) => {
            const cls = classesOf(pc["course_id"])[0] ?? d.classes.find((c) => str(c["course_id"]) === str(pc["course_id"]));
            const term = cls === undefined ? undefined : byId(d.terms, cls["term_id"]);
            return [
              str(term?.["name"]) || "—",
              term === undefined ? "—" : <span className="m">{`${fmtDay(str(term["starts_on"]), zone)} – ${fmtDay(str(term["ends_on"]), zone)}`}</span>,
              str(byId(d.courses, pc["course_id"])?.["title"]),
              teachersOf(d, pc["course_id"]).join(", ") || "—",
              money(priceOf(d, pc["course_id"])),
            ];
          })}
        />
      </Card>
    );
  };

  const bundles = d.offers.filter((o) => o["bundle"] === true && o["state"] !== "ended");
  // A bundle sold to teams is the same courses: shown once, with its seats.
  const shown = bundles.filter((b, i) => bundles.findIndex((x) => x["price"] === b["price"] && d.offerCourses.filter((oc) => oc["offer_id"] === x["id"]).map((oc) => oc["course_id"]).join() === d.offerCourses.filter((oc) => oc["offer_id"] === b["id"]).map((oc) => oc["course_id"]).join()) === i);
  const bundlesCard = (
    <Card
      title={t("o1.bundles")}
      right={
        me.can("offers", "create") ? (
          <Btn small icon="plus" onClick={() => setBundle(null)}>
            {t("bun.new")}
          </Btn>
        ) : undefined
      }
    >
      {shown.length === 0 ? <p className="tiny">{t("o1.noBundles")}</p> : null}
      {shown.map((b) => (
        <div key={str(b["id"])} className="row">
          <Icon name="layers" size={18} style={{ color: "var(--accent)" }} />
          <span className="grow">
            <b>{str(b["title"])}</b>
            <br />
            <span className="tiny">
              {d.offerCourses
                .filter((oc) => str(oc["offer_id"]) === str(b["id"]))
                .map((oc) => str(byId(d.courses, oc["course_id"])?.["title"]))
                .join(" + ")}
            </span>
          </span>
          {b["state"] === "draft" ? <Chip>{t("bun.draft")}</Chip> : null}
          <b className="m">{fmtMoney(Number(b["price"]), port.currency())}</b>
          {me.can("offers", "update") ? (
            <Btn small kind="quiet" onClick={() => setBundle(b)}>
              {t("bun.change")}
            </Btn>
          ) : null}
        </div>
      ))}
    </Card>
  );

  const programmes = [...d.programmes].filter((p) => p["state"] !== "ended" && (p["kind"] !== "years" || port.modules().school)).sort((a, b) => Number(a["id"]) - Number(b["id"]));
  return (
    <Page
      title={title}
      {...(schoolYears.length > 0 ? { picker: <Picker label={t("o1.schoolYear")} value={currentYear} options={schoolYears.map((y) => ({ key: y, label: y }))} onPick={setYear} /> } : {})}
      actions={
        me.can("programmes", "create") ? (
          <Btn kind="primary" small icon="plus" onClick={() => setAdding(true)}>
            {t("o1.newProgramme")}
          </Btn>
        ) : undefined
      }
    >
      <div className="s-cols r15">
        <div className="col" style={{ gap: 16 }}>
          {programmes.length === 0 ? <Note>{t("o1.none", { school })}</Note> : programmes.map(card)}
        </div>
        {bundlesCard}
      </div>
      {closing !== null ? <CloseYear port={port} d={d} classId={closing} onClose={() => setClosing(null)} onDone={load} /> : null}
      {adding ? <NewProgramme port={port} onClose={() => setAdding(false)} onDone={load} /> : null}
      {bundle !== undefined ? <BundleDialog port={port} d={d} offer={bundle} onClose={() => setBundle(undefined)} onDone={load} /> : null}
    </Page>
  );
}

function CloseYear({ port, d, classId, onClose, onDone }: { port: StaffPort; d: ProgrammesData; classId: string; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const plan = closePlan(d, classId);
  const [step, setStep] = useState<1 | 2>(1);
  const [moves, setMoves] = useState<Record<string, Move>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (plan === null) return null;
  const year = str(byId(d.terms, plan.cls["term_id"])?.["school_year"]);
  const moveOf = (pid: string): Move => moves[pid] ?? (plan.next === null ? "left" : "promoted");
  const label = (m: Move) => (m === "promoted" ? t("o1.promoteTo", { year: str(plan.next?.["name"]) }) : m === "repeats" ? t("o1.repeat", { year: str(plan.year["name"]) }) : t("o1.leaves"));
  const counts: Record<Move, number> = { promoted: 0, repeats: 0, left: 0 };
  for (const m of plan.students) counts[moveOf(str(m["person_id"]))] += 1;
  const title = t("o1.closeTitle", { year, cls: str(plan.cls["name"]) });
  if (plan.drafts.length > 0)
    return (
      <Dialog title={title} onClose={onClose} foot={<Btn onClick={() => goStaff("reportcards")}>{t("o1.openReportCards")}</Btn>}>
        <Note tone="t-warn" icon="file-text">
          <b>{t("o1.publishFirst")}</b> {t("o1.drafts", { cls: str(plan.cls["name"]), n: plan.drafts.length })}
        </Note>
      </Dialog>
    );
  return (
    <Dialog
      title={step === 1 ? title : t("o1.checkClose")}
      width={620}
      onClose={onClose}
      foot={
        step === 1 ? (
          <Btn kind="primary" disabled={plan.students.length === 0} onClick={() => setStep(2)}>
            {t("o1.nextCheck")}
          </Btn>
        ) : (
          <>
            <Btn kind="quiet" onClick={() => setStep(1)}>
              {t("o4.back")}
            </Btn>
            <Btn
              kind="primary"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setProblem(null);
                closeYear(port, d, plan, Object.fromEntries(plan.students.map((m) => [str(m["person_id"]), moveOf(str(m["person_id"]))])), t)
                  .then((c) => {
                    say(t("o1.closed", { cls: str(plan.cls["name"]), ...c }));
                    onDone();
                    onClose();
                  })
                  .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                  .finally(() => setBusy(false));
              }}
            >
              {t("o1.closeYearDo")}
            </Btn>
          </>
        )
      }
    >
      {step === 1 ? (
        <>
          <p className="sub">{t("o1.step1")}</p>
          <Table
            label={t("o1.yearMoves")}
            cols={[t("o1.student"), t("o1.nextYear")]}
            rows={plan.students.map((m) => {
              const pid = str(m["person_id"]);
              const name = str(byId(d.people, pid)?.["name"]);
              return [
                <b>{name}</b>,
                <select className="in" aria-label={name} style={{ minHeight: 34 }} value={moveOf(pid)} onChange={(e) => setMoves({ ...moves, [pid]: e.target.value as Move })}>
                  {(plan.next === null ? (["repeats", "left"] as Move[]) : (["promoted", "repeats", "left"] as Move[])).map((k) => (
                    <option key={k} value={k}>
                      {label(k)}
                    </option>
                  ))}
                </select>,
              ];
            })}
          />
        </>
      ) : (
        <>
          <p>
            <span className="m">{counts.promoted}</span> {t("o1.promotedN")} · <span className="m">{counts.repeats}</span> {t("o1.repeatsN")} · <span className="m">{counts.left}</span> {t("o1.leavesN")}
          </p>
          <p className="sub">{t("o1.stays")}</p>
        </>
      )}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}

function NewProgramme({ port, onClose, onDone }: { port: StaffPort; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [v, setV] = useState({ title: "", kind: "track", description: "" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog
      title={t("o1.newProgramme")}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("o3.cancel")}
          </Btn>
          <Btn
            kind="primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setProblem(null);
              newProgramme(port, v, t)
                .then((row) => {
                  say(t("o1.added", { title: str(row["title"]) }));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("o1.add")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-t`} label={t("o1.title")}>
        <input id={`${id}-t`} className="in" maxLength={140} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
      </Field>
      <Field id={`${id}-k`} label={t("o1.kind")}>
        <select id={`${id}-k`} className="in" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>
          <option value="track">{t("o1.kind.track")}</option>
          {port.modules().school ? <option value="years">{t("o1.kind.years")}</option> : null}
        </select>
      </Field>
      <Field id={`${id}-d`} label={t("o1.description")}>
        <textarea id={`${id}-d`} className="in" style={{ minHeight: 80 }} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
      </Field>
      <p className="tiny">{t("o1.addHint")}</p>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}
