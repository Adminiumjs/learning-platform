/**
 * O8 Reports (the office, finance, the head, the owner; comp P4 O8, `designs/plan-92/build/p4.mjs:70–82`). Counts and
 * shares for the picked term, every figure the engine's (`src/reports/o8.ts`: widget queries on a live install), a
 * group under 5 shown as "fewer than 5" (D33), and no student ranked. Map: `workplan/92-t16/1-o8.md`, `5-o8.md`.
 */
import { useEffect, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/messages.ts";
import { WAY_ROWS, type Figures, type ReportScope } from "../../reports/o8.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { Card, Failed, Kpi, Loading, Mono, Small, Table } from "../../staff/parts.tsx";
import { loadFees, outstanding, type FeesBlock } from "../../staff/fees.ts";
import { fmtMoney } from "../../staff/format.ts";
import type { Row, StaffPort } from "../../staff/port.ts";
import { currentTerm } from "../../staff/terms.ts";
import { NoTerms } from "./NoTerms.tsx";

export { currentTerm };

type Scope = Omit<ReportScope, "connectionId" | "table">;

export interface ReportData {
  terms: Row[];
  classes: Row[];
  sessions: Row[];
  settings: Row;
}

const str = (v: unknown) => String(v ?? "");

/** A class of a school year (it has a year level) marks out of 20; any other in percent (O9's scales). */
export const isSchoolClass = (c: Row) => c["year_level_id"] !== null && c["year_level_id"] !== undefined;

/**
 * What the cards are asked over: the term picked; the money from the first of the month its school year's first term
 * starts to today (or the year's last day, for a year gone by); the class whose sessions are drawn; and each of the
 * term's classes with its pass mark.
 */
export function scopeFor(term: Row, data: ReportData, today: string, attendanceClass: number | null): Scope {
  const year = data.terms.filter((t) => t["school_year"] === term["school_year"]);
  const first = year.map((t) => str(t["starts_on"])).sort()[0] ?? str(term["starts_on"]);
  const last = year.map((t) => str(t["ends_on"])).sort().at(-1) ?? str(term["ends_on"]);
  const classes = data.classes.filter((c) => c["term_id"] === term["id"]);
  return {
    money: { from: `${first.slice(0, 8)}01`, to: today < last ? today : last },
    term: { from: str(term["starts_on"]), to: str(term["ends_on"]) },
    attendanceClass: attendanceClass ?? Number(classes[0]?.["id"] ?? 0),
    results: classes.map((c) => ({ classId: Number(c["id"]), courseId: Number(c["course_id"]), passMark: Number(isSchoolClass(c) ? (data.settings["school_pass"] ?? 10) : (data.settings["academy_pass"] ?? 60)) })),
  };
}

/** "1 Sep": the day, then the month (the comps' order, whatever the language's own). */
const short = (day: string, locale = "en-US") => {
  const p = Object.fromEntries(new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).formatToParts(new Date(`${day}T12:00:00Z`)).map((x) => [x.type, x.value]));
  return `${p["day"]} ${p["month"]}`;
};

export default function Reports({ port, preload, figures: given }: ScreenProps & { preload?: ReportData; figures?: Figures }) {
  const { t } = useI18n();
  const [data, setData] = useState<ReportData | null>(preload ?? null);
  const [termId, setTermId] = useState<string | null>(null);
  const [classId, setClassId] = useState<number | null>(null);
  const [figures, setFigures] = useState<Figures | null>(given ?? null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setError(null);
    Promise.all([port.rows("terms"), port.rows("classes"), port.rows("sessions"), port.rows("settings")])
      .then(([terms, classes, sessions, settings]) => setData({ terms, classes, sessions, settings: settings[0] ?? {} }))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const term = data === null ? null : (data.terms.find((x) => str(x["id"]) === termId) ?? currentTerm(data.terms, port.today()));
  const scope = data === null || term === null ? null : scopeFor(term, data, port.today(), classId);
  const key = JSON.stringify(scope);
  useEffect(() => {
    if (scope === null || given !== undefined) return;
    setFigures(null);
    port
      .reports(scope)
      .then(setFigures)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port, key]);

  const title = t("staffnav.reports");
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (data === null) return <Page title={title}>{<Loading />}</Page>;
  const label = (x: Row) => `${str(x["school_year"])} · ${str(x["name"])}`;
  const picker =
    term === null ? undefined : (
      <Picker
        label={t("o8.term")}
        value={str(term["id"])}
        options={[...data.terms].sort((a, b) => str(a["starts_on"]).localeCompare(str(b["starts_on"]))).map((x) => ({ key: str(x["id"]), label: label(x) }))}
        onPick={(k) => {
          setTermId(k);
          setClassId(null);
        }}
      />
    );
  if (term === null || scope === null) return <Page title={title}>{<NoTerms port={port} />}</Page>;
  if (figures === null) return <Page title={title} picker={picker}>{<Loading />}</Page>;

  return <ReportsBody port={port} data={data} term={term} scope={scope} figures={figures} picker={picker} title={title} onClass={setClassId} />;
}

function ReportsBody({ port, data, term, scope, figures, picker, title, onClass }: { port: StaffPort; data: ReportData; term: Row; scope: Scope; figures: Figures; picker: React.ReactNode; title: string; onClass: (id: number) => void }) {
  const { t } = useI18n();
  const money = (n: number) => fmtMoney(n, port.currency());
  // The sample's invoices at once; on live the Fees part's (`staff/fees.ts`), null while it is off (no Invoices).
  const [live, setLive] = useState<FeesBlock | null | undefined>(port.source === "sample" ? null : undefined);
  useEffect(() => {
    if (port.source === "sample") return;
    let gone = false;
    loadFees(port).then(
      (b) => !gone && setLive(b),
      () => !gone && setLive(null),
    );
    return () => {
      gone = true;
    };
  }, [port]);
  const invoices = port.source === "sample" ? (port.extra?.invoices ?? null) : (live?.invoices ?? null);
  const owed = invoices === null ? null : outstanding(invoices, port.source === "sample" ? null : str(term["id"]));
  const due = owed?.invoices ?? [];
  const classes = data.classes.filter((c) => c["term_id"] === term["id"]);
  const className = (id: number) => str(data.classes.find((c) => Number(c["id"]) === id)?.["name"]);

  const ways = WAY_ROWS.filter((w) => w.drawn || (figures.ways[w.key] ?? 0) > 0).map((w) => [w.key, figures.ways[w.key] ?? 0] as const);
  const max = Math.max(1, ...ways.map(([, n]) => n));
  const byWay = (
    <Card title={t("o8.byWay", { term: str(term["name"]) })}>
      {ways.map(([k, n]) => (
        <div key={k} className="row" style={{ gap: 10 }}>
          <span style={{ width: 180, fontSize: 13 }}>{t(`o8.way.${k}` as MessageKey)}</span>
          <div style={{ flex: 1, height: 14, borderRadius: 4, background: "var(--surface-2)" }} aria-hidden="true">
            {n >= 5 ? <span style={{ display: "block", height: "100%", width: `${(n / max) * 100}%`, background: "var(--accent)", borderRadius: 4 }} /> : null}
          </div>
          <span style={{ width: 90, textAlign: "end" }}>
            <Small n={n} />
          </span>
        </div>
      ))}
      <p className="tiny">{t("o8.under5")}</p>
    </Card>
  );

  const sessions = data.sessions
    .filter((s) => Number(s["class_id"]) === scope.attendanceClass && figures.attendance[str(s["id"])] !== undefined)
    .sort((a, b) => Number(a["n"]) - Number(b["n"]));
  const ns = sessions.map((s) => Number(s["n"]));
  const att = (
    <Card
      title={ns.length > 0 ? t("o8.attendance", { cls: className(scope.attendanceClass), from: Math.min(...ns), to: Math.max(...ns) }) : t("o8.attendanceNone", { cls: className(scope.attendanceClass) })}
      right={
        classes.length > 1 ? (
          <select className="in" style={{ width: "auto", minHeight: 32, padding: "4px 8px", fontSize: 12.5 }} aria-label={t("o8.class")} value={scope.attendanceClass} onChange={(e) => onClass(Number(e.target.value))}>
            {classes.map((c) => (
              <option key={str(c["id"])} value={Number(c["id"])}>
                {str(c["name"])}
              </option>
            ))}
          </select>
        ) : undefined
      }
    >
      <div className="row" style={{ alignItems: "flex-end", gap: 8, height: 140, marginTop: 6 }} role="list" aria-label={t("o8.attendanceList")}>
        {sessions.map((s) => {
          const p = figures.attendance[str(s["id"])]!;
          return (
            <div key={str(s["id"])} role="listitem" aria-label={t("o8.sessionShare", { n: Number(s["n"]), p })} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <span className="m tiny">{p}%</span>
              <span style={{ width: "100%", height: p, background: "var(--accent)", borderRadius: "4px 4px 0 0" }} />
              <span className="m tiny">{Number(s["n"])}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );

  // Finance reads no attendance and no grades (T19b A8): its O8 is the money and the ways in.
  const me = port.me();
  const schoolwork = { attendance: me.can("attendance", "read"), grades: me.can("grades", "read") };
  const results = (
    <Card title={t("o8.results")}>
      <Table
        label={t("o8.resultsLabel")}
        cols={[t("o8.class"), t("o8.passing"), t("o8.withMarks")]}
        rows={scope.results
          .filter((r) => (figures.results[str(r.classId)]?.marked ?? 0) > 0)
          .map((r) => {
            const c = data.classes.find((x) => Number(x["id"]) === r.classId)!;
            const f = figures.results[str(r.classId)]!;
            return [`${str(c["name"])} — ${isSchoolClass(c) ? str(term["school_year"]) : str(term["name"])}`, <Small n={f.passing} />, isSchoolClass(c) ? t("o8.marked", { n: f.marked }) : <Mono>{f.marked}</Mono>];
          })}
      />
      <p className="tiny">{t("o8.noRanking")}</p>
    </Card>
  );

  return (
    <Page title={title} picker={picker}>
      <div className="s-grid s-kpis">
        <Kpi label={t("o8.sales", { from: short(scope.money.from), to: short(scope.money.to) })} value={money(figures.sales)} sub={t("o8.vatIncluded")} />
        <Kpi label={t("o8.refunds")} value={`−${money(figures.refunds.amount)}`} sub={t(figures.refunds.count === 1 ? "o8.refunds1" : "o8.refundsN", { n: figures.refunds.count })} />
        {invoices === null ? (
          <Kpi label={t("o8.feesDue")} value="—" sub={t("o8.feesWaits")} />
        ) : (
          <Kpi label={t("o8.feesDue")} value={money(owed?.amount ?? 0)} sub={t(due.length === 1 ? "o8.invoices1" : "o8.invoicesN", { n: due.length, what: due.length === 1 ? (due[0]!.what.split(" · ")[0] ?? "") : "" })} />
        )}
        <Kpi label={t("o8.completion")} value={<Small n={figures.completion} />} sub={t("o8.finished")} />
      </div>
      <div className="s-cols r14">
        <div className="col" style={{ gap: 16 }}>
          {byWay}
          {schoolwork.attendance ? att : null}
        </div>
        {schoolwork.grades ? results : null}
      </div>
    </Page>
  );
}
