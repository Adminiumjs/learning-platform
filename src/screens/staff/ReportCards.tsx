/**
 * O7 Report cards (the office, the head, the owner; comp P4 O7 and its publish states, `designs/plan-92/build/
 * p4.mjs:57–68`, the print layout `p1.mjs:218`). A class's term: drafts made from the gradebook (a line per graded
 * item, attendance from the register), a comment per line, publish in two steps (type the class), the A4 print
 * layout, and a student's transcript across years. The e-mail to students and guardians is LA19's. Map:
 * `workplan/92-t16/13-o7.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { Page, Picker } from "../../staff/Frame.tsx";
import { fmtDate, fmtDay } from "../../staff/format.ts";
import { Btn, Card, Chip, Dialog, Failed, Field, Icon, Loading, Note, NotYet, Table } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";
import { currentTerm } from "../../staff/terms.ts";

export interface CardsData {
  settings: Row | null;
  terms: Row[];
  classes: Row[];
  courses: Row[];
  years: Row[];
  members: Row[];
  people: Row[];
  staff: Row[];
  classStaff: Row[];
  items: Row[];
  grades: Row[];
  attendance: Row[];
  cards: Row[];
  lines: Row[];
}
const REFS = ["settings", "terms", "classes", "courses", "year_levels", "class_members", "people", "staff", "class_staff", "grade_items", "grades", "attendance", "report_cards", "report_card_lines"] as const;
export async function loadCards(port: StaffPort): Promise<CardsData> {
  const all = await Promise.all(REFS.map((r) => port.rows(r)));
  const [settings, terms, classes, courses, years, members, people, staff, classStaff, items, grades, attendance, cards, lines] = all as Row[][];
  return { settings: settings![0] ?? null, terms: terms!, classes: classes!, courses: courses!, years: years!, members: members!, people: people!, staff: staff!, classStaff: classStaff!, items: items!, grades: grades!, attendance: attendance!, cards: cards!, lines: lines! };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const byId = (rows: Row[], id: unknown) => rows.find((r) => str(r["id"]) === str(id));
const same = (a: unknown, b: unknown) => str(a) === str(b);

/** A school class: one with a year (report cards are the school module's). */
export const schoolClasses = (d: CardsData, termId: unknown) => d.classes.filter((c) => same(c["term_id"], termId) && c["year_level_id"] !== null && c["year_level_id"] !== undefined);
/** The class's students: members in this term (those who left at a year's close still get their card). */
export const studentsOf = (d: CardsData, cls: Row) => d.members.filter((m) => same(m["class_id"], cls["id"])).map((m) => byId(d.people, m["person_id"])).filter((p): p is Row => p !== undefined);
/** The class's graded items: its course's gradebook items that hold a mark for someone in it. */
export function areasOf(d: CardsData, cls: Row): Row[] {
  const ids = new Set(studentsOf(d, cls).map((p) => str(p["id"])));
  return d.items
    .filter((i) => same(i["course_id"], cls["course_id"]) && d.grades.some((g) => same(g["grade_item_id"], i["id"]) && ids.has(str(g["person_id"])) && num(g["mark"]) !== null))
    .sort((a, b) => Number(a["position"]) - Number(b["position"]));
}
export const markOf = (d: CardsData, item: Row, personId: unknown) => num(d.grades.find((g) => same(g["grade_item_id"], item["id"]) && same(g["person_id"], personId))?.["mark"]);
/** Attendance in the class: present or late of the sessions marked for the student (an excused one counts for neither), a percent with one decimal. */
export function attendanceOf(d: CardsData, cls: Row, personId: unknown): number | null {
  const marks = d.attendance.filter((a) => same(a["class_id"], cls["id"]) && same(a["person_id"], personId) && a["mark"] !== "excused");
  if (marks.length === 0) return null;
  return Math.round((marks.filter((a) => a["mark"] === "present" || a["mark"] === "late").length / marks.length) * 1000) / 10;
}
export const cardOf = (d: CardsData, cls: Row, personId: unknown) => d.cards.find((c) => same(c["class_id"], cls["id"]) && same(c["person_id"], personId));
export const linesOf = (d: CardsData, card: Row) => d.lines.filter((l) => same(l["report_card_id"], card["id"])).sort((a, b) => Number(a["position"]) - Number(b["position"]));
/** "2026/27 · Term 1 · Teen B1", the title a card carries. */
export const titleFor = (d: CardsData, cls: Row) => {
  const term = byId(d.terms, cls["term_id"]);
  return [str(term?.["school_year"]), str(term?.["name"]), str(cls["name"])].filter((x) => x !== "").join(" · ");
};
/** The class's code to type before publishing: its name in capitals. */
export const confirmWord = (cls: Row) => str(cls["name"]).toLocaleUpperCase("en-US");
const teacherOf = (d: CardsData, cls: Row) => {
  const cs = d.classStaff.find((x) => same(x["class_id"], cls["id"]) && x["role"] !== "assistant");
  const s = cs === undefined ? undefined : byId(d.staff, cs["staff_id"]);
  return s === undefined ? null : (s["user_id"] ?? null);
};

/**
 * Drafts from the gradebook: a card for each student who has none, and on every draft a line per graded item (marks
 * brought up to date; the comments written stay) and the attendance. Published cards are never touched.
 */
export async function draftFromGradebook(port: StaffPort, d: CardsData, cls: Row, t: T): Promise<{ made: number; updated: number }> {
  const areas = areasOf(d, cls);
  if (areas.length === 0) throw new Error(t("o7.noMarks", { cls: str(cls["name"]) }));
  const term = byId(d.terms, cls["term_id"]);
  const scale = areas.every((a) => num(a["out_of"]) === 20) ? "twenty" : "percent";
  let made = 0;
  let updated = 0;
  for (const p of studentsOf(d, cls)) {
    let card = cardOf(d, cls, p["id"]);
    if (card !== undefined && card["state"] !== "draft") continue;
    const attendance = attendanceOf(d, cls, p["id"]);
    if (card === undefined) {
      card = await port.create("report_cards", { person_id: p["id"], class_id: cls["id"], term_id: cls["term_id"], title: titleFor(d, cls), scale, attendance, state: "draft", due_on: term === undefined ? null : str(term["ends_on"]).slice(0, 10), teacher: teacherOf(d, cls) });
      made += 1;
    } else {
      if (num(card["attendance"]) !== attendance) await port.update("report_cards", card["id"], { attendance });
      updated += 1;
    }
    const have = d.lines.filter((l) => same(l["report_card_id"], card!["id"]));
    for (const [i, a] of areas.entries()) {
      const mark = markOf(d, a, p["id"]);
      const line = have.find((l) => l["area"] === a["title"]);
      if (line === undefined) await port.create("report_card_lines", { report_card_id: card["id"], area: str(a["title"]).slice(0, 80), mark, position: i + 1 });
      else if (num(line["mark"]) !== mark) await port.update("report_card_lines", line["id"], { mark });
    }
  }
  return { made, updated };
}

export interface CommentsInput {
  comment: string;
  outcome: string;
  lines: Record<string, string>;
}
export async function saveComments(port: StaffPort, d: CardsData, card: Row, v: CommentsInput): Promise<void> {
  const clean = (s: string, max: number) => (s.trim() === "" ? null : s.trim().slice(0, max));
  if (str(card["comment"]) !== v.comment.trim() || str(card["outcome"]) !== v.outcome.trim()) await port.update("report_cards", card["id"], { comment: clean(v.comment, 4000), outcome: clean(v.outcome, 140) });
  for (const l of linesOf(d, card)) {
    const next = v.lines[str(l["id"])];
    if (next !== undefined && next.trim() !== str(l["comment"])) await port.update("report_card_lines", l["id"], { comment: clean(next, 500) });
  }
}

/** Publish the class's drafts, once its name is typed. A card with no lines is refused: it has nothing to show. */
export async function publish(port: StaffPort, d: CardsData, cls: Row, typed: string, t: T): Promise<number> {
  if (typed.trim().toLocaleUpperCase("en-US") !== confirmWord(cls)) throw new Error(t("o7.typeExact", { word: confirmWord(cls) }));
  const drafts = d.cards.filter((c) => same(c["class_id"], cls["id"]) && c["state"] === "draft");
  if (drafts.length === 0) throw new Error(t("o7.noDrafts"));
  const empty = drafts.filter((c) => linesOf(d, c).length === 0);
  if (empty.length > 0) throw new Error(t("o7.emptyCards", { n: empty.length }));
  for (const c of drafts) await port.update("report_cards", c["id"], { state: "published" });
  return drafts.length;
}

/** A student's cards across years: the year and class, the outcome, the average of the marks. */
export function transcriptOf(d: CardsData, personId: unknown) {
  return d.cards
    .filter((c) => same(c["person_id"], personId))
    .sort((a, b) => str(a["created_at"]).localeCompare(str(b["created_at"])))
    .map((c) => {
      const marks = linesOf(d, c)
        .map((l) => num(l["mark"]))
        .filter((m): m is number => m !== null);
      const parts = str(c["title"]).split(" · ");
      return { card: c, year: parts.length >= 3 ? `${parts[0]} · ${parts.at(-1)}` : str(c["title"]), published: c["state"] === "published", average: marks.length === 0 ? null : Math.round((marks.reduce((a, b) => a + b, 0) / marks.length) * 10) / 10 };
    });
}

const outOf = (card: Row) => (card["scale"] === "twenty" ? " / 20" : card["scale"] === "percent" ? "%" : "");

export default function ReportCards({ port, preload, dialog: startDialog = null }: ScreenProps & { preload?: CardsData; dialog?: "publish" | "publish2" | "transcript" | "comments" | null }) {
  const { t } = useI18n();
  const [d, setD] = useState<CardsData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [termId, setTermId] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<typeof startDialog>(startDialog);
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = () => {
    setError(null);
    loadCards(port)
      .then(setD)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("staffnav.reportcards");
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;

  const me = port.me();
  const zone = port.zone();
  const term = (termId === null ? undefined : byId(d.terms, termId)) ?? currentTerm(d.terms, port.today());
  const classes = term === null ? [] : schoolClasses(d, term["id"]);
  const cls = (classId === null ? undefined : byId(classes, classId)) ?? classes[0];
  const terms = [...d.terms].sort((a, b) => str(a["starts_on"]).localeCompare(str(b["starts_on"])));
  const picker =
    term === null ? undefined : (
      <Picker
        label={t("o8.term")}
        value={cls === undefined ? str(term["id"]) : `${str(term["id"])}/${str(cls["id"])}`}
        options={terms.flatMap((x) => {
          const cs = schoolClasses(d, x["id"]);
          return cs.length === 0 ? [{ key: str(x["id"]), label: `${str(x["school_year"])} · ${str(x["name"])}` }] : cs.map((c) => ({ key: `${str(x["id"])}/${str(c["id"])}`, label: `${str(x["school_year"])} · ${str(x["name"])} · ${str(c["name"])}` }));
        })}
        onPick={(k) => {
          const [tid, cid] = k.split("/");
          setTermId(tid ?? null);
          setClassId(cid ?? null);
        }}
      />
    );
  if (cls === undefined) return <Page title={title} {...(picker !== undefined ? { picker } : {})}>{<Note>{t("o7.noClasses")}</Note>}</Page>;

  const students = studentsOf(d, cls);
  const areas = areasOf(d, cls);
  // The comp shows two marks a row; every line is on the card itself (Comments, the print layout).
  const shown = areas.slice(0, 2);
  const cards = students.map((p) => cardOf(d, cls, p["id"])).filter((c): c is Row => c !== undefined);
  const drafts = cards.filter((c) => c["state"] === "draft");
  const state = cards.length === 0 ? null : drafts.length > 0 ? "draft" : "published";
  const due = drafts.map((c) => str(c["due_on"]).slice(0, 10)).find((x) => x !== "") ?? str(term?.["ends_on"]).slice(0, 10);
  const canWrite = me.can("report_cards", "update");

  const draftCard = (
    <Card
      title={`${str(term!["name"])} ${str(term!["school_year"])} · ${str(cls["name"])}`}
      right={state === null ? <Chip>{t("o7.none")}</Chip> : state === "draft" ? <Chip>{t("o7.draft")}</Chip> : <Chip tone="t-pos">{t("o7.published")}</Chip>}
    >
      <p className="tiny">
        {t("o7.from")} {due !== "" ? <>{t("o7.due")} <span className="m">{fmtDay(due, zone)}</span></> : null}
      </p>
      <Table
        label={t("o7.drafts")}
        cols={[t("o7.student"), ...shown.map((a) => str(a["title"]).replace(/\s+\d+$/, "")), t("o7.attendance"), ""]}
        rowKey={(i) => str(students[i]!["id"])}
        rows={students.map((p) => {
          const card = cardOf(d, cls, p["id"]);
          const att = card !== undefined ? num(card["attendance"]) : attendanceOf(d, cls, p["id"]);
          return [
            <b>{str(p["name"])}</b>,
            ...shown.map((a) => {
              const line = card === undefined ? undefined : linesOf(d, card).find((l) => l["area"] === a["title"]);
              const m = line !== undefined ? num(line["mark"]) : markOf(d, a, p["id"]);
              return <span className="m">{m === null ? "—" : m}</span>;
            }),
            <span className="m">{att === null ? "—" : `${att}%`}</span>,
            card !== undefined && card["state"] === "draft" && canWrite ? (
              <Btn kind="quiet" small onClick={() => setCommentsFor(str(card["id"]))}>
                {t("o7.comments")}
              </Btn>
            ) : (
              ""
            ),
          ];
        })}
      />
      <div className="row wrap">
        {canWrite && drafts.length > 0 ? (
          <Btn kind="primary" small icon="send" onClick={() => setDialog("publish")}>
            {t("o7.publish")}
          </Btn>
        ) : null}
        <Btn small onClick={() => setDialog("transcript")}>
          {t("o7.transcripts")}
        </Btn>
        {canWrite && (cards.length < students.length || drafts.length > 0) ? (
          <Btn
            kind="quiet"
            small
            icon="refresh-cw"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setProblem(null);
              draftFromGradebook(port, d, cls, t)
                .then((r) => {
                  say(t("o7.drafted", { made: r.made, updated: r.updated }));
                  load();
                })
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {cards.length < students.length ? t("o7.makeDrafts") : t("o7.refresh")}
          </Btn>
        ) : null}
      </div>
      {port.source === "live" ? <NotYet what={t("o2.mail")} /> : null}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Card>
  );

  // The print layout shows the class's latest published card, else a draft of it.
  const sample = [...d.cards].filter((c) => students.some((p) => same(p["id"], c["person_id"]))).sort((a, b) => (a["state"] === b["state"] ? str(b["created_at"]).localeCompare(str(a["created_at"])) : a["state"] === "published" ? -1 : 1))[0];
  const printCard = (
    <Card
      title={t("o7.print")}
      right={
        <span className="row" style={{ gap: 8 }}>
          <Chip>A4</Chip>
          {sample !== undefined ? (
            <Btn kind="quiet" small icon="printer" onClick={() => window.print()}>
              {t("o7.printDo")}
            </Btn>
          ) : null}
        </span>
      }
    >
      {sample === undefined ? <p className="tiny">{t("o7.nothingToPrint")}</p> : <PrintedCard d={d} card={sample} zone={zone} />}
    </Card>
  );

  const commentsCard = commentsFor === null ? undefined : byId(d.cards, commentsFor);
  return (
    <Page title={title} {...(picker !== undefined ? { picker } : {})}>
      <div className="s-cols even">
        {draftCard}
        {printCard}
      </div>
      {dialog === "publish" || dialog === "publish2" ? <PublishDialog port={port} d={d} cls={cls} n={drafts.length} step={dialog === "publish2" ? 2 : 1} onClose={() => setDialog(null)} onDone={load} /> : null}
      {dialog === "transcript" ? <TranscriptDialog d={d} students={students} onClose={() => setDialog(null)} /> : null}
      {commentsCard !== undefined || dialog === "comments" ? <CommentsDialog port={port} d={d} card={commentsCard ?? cards[0]!} onClose={() => (setCommentsFor(null), setDialog(null))} onDone={load} /> : null}
    </Page>
  );
}

/** The printed report card, A4: the school's name and address, the student, a line per subject, the outcome. */
export function PrintedCard({ d, card, zone }: { d: CardsData; card: Row; zone: string }) {
  const { t } = useI18n();
  const person = byId(d.people, card["person_id"]);
  const cls = byId(d.classes, card["class_id"]);
  const year = byId(d.years, cls?.["year_level_id"]) ?? d.years.find((y) => str(card["title"]).endsWith(str(y["name"])));
  const teacher = d.staff.find((s) => same(s["user_id"], card["teacher"]));
  const pass = num(d.settings?.["school_pass"]);
  return (
    <div className="rc-print card pad-s col" style={{ gap: 10 }}>
      <div className="row" style={{ borderBottom: "2px solid var(--fg)", paddingBottom: 10 }}>
        <span className="s-logo" aria-hidden="true">
          <Icon name="layout-grid" size={17} />
        </span>
        <div className="grow">
          <b>{str(d.settings?.["school_name"])}</b>
          <p className="tiny">{str(d.settings?.["address"])}</p>
        </div>
        <div style={{ textAlign: "end" }}>
          <b>{t("o7.reportCard")}</b>
          <p className="tiny">{str(card["title"])}</p>
        </div>
      </div>
      <div className="row">
        <span className="grow">
          <b>{str(person?.["name"])}</b>
          {year !== undefined ? ` · ${str(year["name"])}` : ""}
        </span>
        <span className="tiny">{card["scale"] === "twenty" ? t("o7.scale20", { pass: pass ?? 10 }) : card["scale"] === "percent" ? t("o7.scalePct", { pass: num(d.settings?.["academy_pass"]) ?? 50 }) : ""}</span>
      </div>
      <Table
        label={t("o7.reportCard")}
        cols={[t("o7.subject"), t("o7.mark"), t("o7.comment")]}
        rows={linesOf(d, card).map((l) => [<b>{str(l["area"])}</b>, <span className="m">{num(l["mark"]) === null ? "—" : `${num(l["mark"])}${outOf(card)}`}</span>, str(l["comment"])])}
      />
      <div className="row">
        <span className="grow">
          {t("o7.attendance")}: <span className="m">{num(card["attendance"]) === null ? "—" : `${num(card["attendance"])}%`}</span>
        </span>
        <b>{str(card["outcome"])}</b>
      </div>
      {str(card["comment"]) !== "" ? <p className="sub">{str(card["comment"])}</p> : null}
      <p className="tiny">
        {[str(teacher?.["name"]), card["state"] === "published" ? <>{t("o7.publishedOn")} <span className="m">{fmtDate(str(card["published_at"]), zone)}</span></> : t("o7.draft")].filter((x) => x !== "").map((x, i) => (
          <span key={i}>
            {i > 0 ? " · " : ""}
            {x}
          </span>
        ))}
      </p>
    </div>
  );
}

function PublishDialog({ port, d, cls, n, step: startStep, onClose, onDone }: { port: StaffPort; d: CardsData; cls: Row; n: number; step: 1 | 2; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [step, setStep] = useState<1 | 2>(startStep);
  const [typed, setTyped] = useState(startStep === 2 ? confirmWord(cls) : "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog
      title={step === 1 ? (n === 1 ? t("o7.publish1") : t("o7.publishN", { n })) : t("o7.confirm")}
      width={480}
      onClose={onClose}
      foot={
        step === 1 ? (
          <>
            <Btn kind="quiet" onClick={onClose}>
              {t("o3.cancel")}
            </Btn>
            <Btn kind="primary" onClick={() => setStep(2)}>
              {t("o7.next")}
            </Btn>
          </>
        ) : (
          <>
            <Btn kind="quiet" onClick={() => setStep(1)}>
              {t("o4.back")}
            </Btn>
            <Btn
              kind="primary"
              disabled={busy || typed.trim().toLocaleUpperCase("en-US") !== confirmWord(cls)}
              onClick={() => {
                setBusy(true);
                setProblem(null);
                publish(port, d, cls, typed, t)
                  .then((k) => {
                    say(t("o7.publishedN", { n: k }));
                    onDone();
                    onClose();
                  })
                  .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                  .finally(() => setBusy(false));
              }}
            >
              {t("o7.publishDo")}
            </Btn>
          </>
        )
      }
    >
      {step === 1 ? (
        <p className="sub">{t("o7.publishWhat")}</p>
      ) : (
        <Field id={`${id}-c`} label={t("o7.typeToPublish", { word: confirmWord(cls) })}>
          <input id={`${id}-c`} className="in m" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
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

function TranscriptDialog({ d, students, onClose }: { d: CardsData; students: Row[]; onClose: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const withCards = students.filter((p) => d.cards.some((c) => same(c["person_id"], p["id"])));
  const [who, setWho] = useState(str((withCards[0] ?? students[0])?.["id"]));
  const person = byId(d.people, who);
  const rows = transcriptOf(d, who);
  return (
    <Dialog title={t("o7.transcriptOf", { name: str(person?.["name"]) })} width={560} onClose={onClose}>
      <Field id={`${id}-s`} label={t("o7.student")}>
        <select id={`${id}-s`} className="in" value={who} onChange={(e) => setWho(e.target.value)}>
          {students.map((p) => (
            <option key={str(p["id"])} value={str(p["id"])}>
              {str(p["name"])}
            </option>
          ))}
        </select>
      </Field>
      {rows.length === 0 ? (
        <p className="tiny">{t("o7.noTranscript")}</p>
      ) : (
        <Table
          label={t("o7.transcript")}
          cols={[t("o7.year"), t("o7.outcome"), t("o7.average")]}
          rows={rows.map((r) => [r.year, r.published ? str(r.card["outcome"]) || "—" : t("o7.inProgress"), r.published && r.average !== null ? <span className="m">{`${r.average}${outOf(r.card)}`}</span> : "—"])}
        />
      )}
    </Dialog>
  );
}

function CommentsDialog({ port, d, card, onClose, onDone }: { port: StaffPort; d: CardsData; card: Row; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const lines = linesOf(d, card);
  const [v, setV] = useState<CommentsInput>({ comment: str(card["comment"]), outcome: str(card["outcome"]), lines: Object.fromEntries(lines.map((l) => [str(l["id"]), str(l["comment"])])) });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const person = byId(d.people, card["person_id"]);
  return (
    <Dialog
      title={t("o7.commentsFor", { name: str(person?.["name"]) })}
      width={620}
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
              saveComments(port, d, card, v)
                .then(() => {
                  say(t("o7.commentsSaved"));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("staff.save")}
          </Btn>
        </>
      }
    >
      {lines.map((l) => (
        <Field key={str(l["id"])} id={`${id}-${str(l["id"])}`} label={`${str(l["area"])} · ${num(l["mark"]) ?? "—"}${outOf(card)}`}>
          <input id={`${id}-${str(l["id"])}`} className="in" maxLength={500} value={v.lines[str(l["id"])] ?? ""} onChange={(e) => setV({ ...v, lines: { ...v.lines, [str(l["id"])]: e.target.value } })} />
        </Field>
      ))}
      <Field id={`${id}-o`} label={t("o7.outcome")}>
        <input id={`${id}-o`} className="in" maxLength={140} value={v.outcome} onChange={(e) => setV({ ...v, outcome: e.target.value })} />
      </Field>
      <Field id={`${id}-c`} label={t("o7.comment")}>
        <textarea id={`${id}-c`} className="in" style={{ minHeight: 80 }} value={v.comment} onChange={(e) => setV({ ...v, comment: e.target.value })} />
      </Field>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}
