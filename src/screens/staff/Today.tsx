/**
 * E1 Today (teachers, assistants, open-teaching instructors, the head, the owner; comp P3 E1 (+1024, +Arabic) and E1r,
 * `designs/plan-92/build/p3.mjs:16–27`). "Needs you now": work to grade, unanswered questions, reports, extension
 * requests, each with the screen that settles it; this week's classes, today's with its live panel (E7); and when the
 * next lessons open for the class. The rule is `lib/today.ts`. Map: `workplan/92-t15a/1-today.md`.
 */
import { useEffect, useState, type ReactNode } from "react";

import { surfaceBase } from "@adminiumjs/app-kit/url";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { STAFF_SCREENS_BUILT } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { ownClasses, scopesFor, teachersOf, todayFor, TODAY_REFS, type Need, type NeedKind, type Scope, type TodayData } from "../../lib/today.ts";
import { nowOf } from "../../staff/clock.ts";
import { fmtDay, fmtTime } from "../../staff/format.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import type { StaffIconName } from "../../staff/icons.ts";
import { Btn, Card, Chip, Failed, Icon, Loading, Mono, Table } from "../../staff/parts.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { goStaff } from "../../staff/state.ts";
import type { StaffView } from "../../surface-nav.ts";

/** E1's rows, each table this person may read (a role that reads none of one gets it empty: the instructor's people). */
export async function loadToday(port: StaffPort): Promise<TodayData> {
  const me = port.me();
  const rows = await Promise.all(TODAY_REFS.map((ref) => (me.can(ref, "read") ? port.rows(ref) : Promise.resolve([]))));
  const [staff, courseStaff, classStaff, courses, classes, classMembers, terms, modules, lessons, classReleases, sessions, assignments, submissions, attempts, posts, reports, extensions, people] = rows;
  return { staff: staff!, courseStaff: courseStaff!, classStaff: classStaff!, courses: courses!, classes: classes!, classMembers: classMembers!, terms: terms!, modules: modules!, lessons: lessons!, classReleases: classReleases!, sessions: sessions!, assignments: assignments!, submissions: submissions!, attempts: attempts!, posts: posts!, reports: reports!, extensions: extensions!, people: people! };
}

/**
 * E7 opens as a narrow window beside the call (420–480 px, plan §5); where a window can't be opened (blocked, or no
 * window at all), the panel takes this one.
 */
export function openLivePanel(sessionId: string): void {
  const base = typeof location === "undefined" ? "" : surfaceBase(location.pathname, import.meta.env.BASE_URL);
  const opened = typeof window === "undefined" || base === "" ? null : window.open(`${base.endsWith("/") ? base : `${base}/`}live-class/${encodeURIComponent(sessionId)}`, `lp-live-${sessionId}`, "popup,width=460,height=900");
  if (opened === null) goStaff("liveclass", sessionId);
}

const ICON: Record<NeedKind, StaffIconName> = { grade: "clipboard-check", questions: "circle-help", reports: "flag", extensions: "calendar-plus" };
/** Where each need is settled: E8 Grading, E9 Discussion and reviews, E6 Classes (T15b's screens). */
const OPENS: Record<NeedKind, StaffView> = { grade: "grading" as StaffView, questions: "discussion" as StaffView, reports: "discussion" as StaffView, extensions: "classes" as StaffView };

function needWords(n: Need, t: T, zone: string, locale: string): { title: string; line: ReactNode } {
  const when = (v: string) => `${fmtDay(v, zone, locale)}, ${fmtTime(v, zone, locale)}`;
  switch (n.kind) {
    case "grade": {
      const f = n.first!;
      const at = f.at === null ? "" : when(f.at);
      const [before, after] = (f.name === null ? t("e1.gradeLineNoName", { what: f.what, at: "\u0000" }) : t("e1.gradeLine", { name: f.name, what: f.what, at: "\u0000" })).split("\u0000") as [string, string?];
      return { title: t("e1.grade", { n: n.count }), line: <>{before}<Mono>{at}</Mono>{after ?? ""}</> };
    }
    case "questions":
      return { title: n.count === 1 ? t("e1.questionsOne") : t("e1.questionsMany", { n: n.count }), line: n.names.length > 0 ? n.names.join(", ") : t("e1.questionsFrom", { n: n.count }) };
    case "reports":
      return { title: n.count === 1 ? t("e1.reportsOne") : t("e1.reportsMany", { n: n.count }), line: n.first?.what ? t("e1.reportLesson", { lesson: n.first.what }) : t("e1.reportClass") };
    case "extensions": {
      const f = n.first!;
      const [before, after] = t("e1.extensionLine", { name: f.name ?? "", what: f.what, until: "\u0000" }).split("\u0000") as [string, string?];
      return { title: n.count === 1 ? t("e1.extensionsOne") : t("e1.extensionsMany", { n: n.count }), line: <>{before}<Mono>{n.until === null ? "" : fmtDay(n.until, zone, locale)}</Mono>{after ?? ""}</> };
    }
  }
}

export default function Today({ port, scope: initial, now: at, preload }: ScreenProps & { scope?: string; now?: string; preload?: TodayData }) {
  const { t, locale } = useI18n();
  const [d, setD] = useState<TodayData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(initial ?? null);
  const me = port.me();
  const zone = port.zone();
  const today = port.today();
  const now = at ?? nowOf(port);
  const load = () => {
    setError(null);
    loadToday(port)
      .then(setD)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
  }, [port]); // eslint-disable-line react-hooks/exhaustive-deps

  const who = { id: me.id, role: me.role };
  const scopes = d === null ? [] : scopesFor(d, who);
  // The picker starts on the person's own class (CD198): their first; "All my classes" when they keep more than a few.
  const options = [...scopes.map((s) => ({ key: s.key, label: s.label })), ...(scopes.length > 1 ? [{ key: "all", label: t("e1.all") }] : [])];
  const picked = key ?? options[0]?.key ?? "all";
  const scope: Scope = scopes.find((s) => s.key === picked)?.scope ?? { kind: "all" };
  const day = fmtDay(`${today}T12:00:00Z`, "UTC", locale);

  if (error !== null) return <Page title={t("e1.title")}><Failed message={error} onRetry={load} /></Page>;
  if (d === null) return <Page title={t("e1.title")}><Loading /></Page>;

  const view = todayFor(d, who, scope, today, now, zone);
  const picker = options.length > 0 ? <Picker label={t("e1.picker")} value={picked} options={options} onPick={setKey} /> : undefined;
  const built = (v: StaffView) => STAFF_SCREENS_BUILT[v] !== undefined;

  const needs = (
    <Card title={t("e1.needs")} right={view.total > 0 ? <Chip tone="t-warn">{view.total}</Chip> : undefined}>
      {view.needs.length === 0 ? (
        <p className="tiny">{t("e1.nothing")}</p>
      ) : (
        <ul className="col" style={{ gap: 0, listStyle: "none", margin: 0, padding: 0 }}>
          {view.needs.map((n) => {
            const w = needWords(n, t, zone, locale);
            return (
              <li key={n.kind} className="row" style={{ padding: "12px 0", borderTop: "1px solid var(--border)" }}>
                <Icon name={ICON[n.kind]} size={19} style={{ color: "var(--accent)" }} />
                <span className="grow">
                  <b>{w.title}</b>
                  <br />
                  <span className="tiny">{w.line}</span>
                </span>
                <Btn small disabled={!built(OPENS[n.kind])} onClick={() => goStaff(OPENS[n.kind])}>
                  {t(`e1.open.${n.kind}`)}
                </Btn>
              </li>
            );
          })}
        </ul>
      )}
      {me.role === "assistant" ? (
        <p className="tiny">{t("e1.assistant", { classes: ownClasses(d, who).map((c) => String(c["name"])).join(", "), teachers: teachersOf(d, who).join(" and ") })}</p>
      ) : null}
      {me.role === "instructor" ? <p className="tiny">{t("e1.instructor")}</p> : null}
    </Card>
  );

  // An open-teaching instructor teaches no class (their courses are recorded): E1r draws them no week.
  const week =
    me.role === "instructor" ? null : (
      <Card title={t("e1.week")}>
        {view.week.length === 0 ? (
          <p className="tiny">{t("e1.noWeek")}</p>
        ) : (
          <Table
            label={t("e1.classes")}
            cols={[t("e1.when"), t("e1.class"), ""]}
            rowKey={(i) => String(view.week[i]!.session["id"])}
            rows={view.week.map((w) => [
              <Mono>{`${fmtDay(String(w.session["starts_at"]), zone, locale)}, ${fmtTime(String(w.session["starts_at"]), zone, locale)}`}</Mono>,
              <>
                <b>{t("e1.session", { name: w.className, n: String(w.session["n"]) })}</b>
                <br />
                <span className="tiny">{w.recorded ? t("e1.recorded", { n: w.students }) : t("e1.notRecorded", { n: w.students })}</span>
              </>,
              w.today ? (
                <Btn kind="primary" small icon="video" onClick={() => openLivePanel(String(w.session["id"]))}>
                  {t("e1.live")}
                </Btn>
              ) : (
                ""
              ),
            ])}
          />
        )}
        {view.next !== null ? (
          <div className="lock">
            <Icon name="lock-open" size={16} />
            <span>
              {t("e1.opens", { what: view.next.module })} <Mono>{`${fmtDay(view.next.at, zone, locale)}, ${fmtTime(view.next.at, zone, locale)}`}</Mono>
            </span>
          </div>
        ) : null}
      </Card>
    );

  return (
    <Page title={t("e1.title")} sub={view.termWeek === null ? day : t("e1.sub", { day, n: view.termWeek.n, of: view.termWeek.of })} picker={picker}>
      {week === null ? needs : <div className="s-cols even">{needs}{week}</div>}
    </Page>
  );
}
