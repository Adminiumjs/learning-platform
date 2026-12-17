/**
 * E15 Gradebook (teachers, the head, the owner; comp P3 E15 and Marta's E15m, `designs/plan-92/build/p3.mjs:127–133`).
 * A course's items by student, listed by name and never ranked; its categories and weights (plan §4.6), changed in a
 * dialog that refuses anything but 100 in all; an item added for marks given on paper, typed straight into the table.
 * The weighted result is `lib/gradebook.ts`'s, the rule the student's Grades reads too. Map:
 * `workplan/92-t18/1-gradebook.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { parseMark, resultOn, resultShare, scaleTop, weightsProblem, type BookCategory, type BookItem, type Scale } from "../../lib/gradebook.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { Btn, Card, Chip, Dialog, Failed, Field, IconBtn, Loading, Mono, Note, Table } from "../../staff/parts.tsx";
import type { Row, StaffMe, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";

export interface BookData {
  settings: Row | null;
  courses: Row[];
  staff: Row[];
  courseStaff: Row[];
  enrolments: Row[];
  classes: Row[];
  members: Row[];
  people: Row[];
  categories: Row[];
  items: Row[];
  grades: Row[];
}
const REFS = ["settings", "courses", "staff", "course_staff", "enrolments", "classes", "class_members", "people", "grade_categories", "grade_items", "grades"] as const;
export async function loadBook(port: StaffPort): Promise<BookData> {
  const [settings, courses, staff, courseStaff, enrolments, classes, members, people, categories, items, grades] = (await Promise.all(REFS.map((r) => port.rows(r)))) as Row[][];
  return { settings: settings![0] ?? null, courses: courses!, staff: staff!, courseStaff: courseStaff!, enrolments: enrolments!, classes: classes!, members: members!, people: people!, categories: categories!, items: items!, grades: grades! };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const same = (a: unknown, b: unknown) => str(a) === str(b);
const byPos = (a: Row, b: Row) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0) || str(a["id"]).localeCompare(str(b["id"]), "en", { numeric: true });

/**
 * The courses a person keeps a gradebook for: a teacher's own (listed on `course_staff`; Adminium limits a teacher's
 * rows to their own anyway, the sample doesn't), everyone else's every course that has items or students.
 */
export function coursesFor(d: BookData, me: StaffMe): Row[] {
  const mine = me.role === "teacher" || me.role === "assistant" || me.role === "instructor";
  const staffIds = new Set(d.staff.filter((s) => same(s["user_id"], me.id)).map((s) => str(s["id"])));
  const listed = (c: Row) => d.courseStaff.some((x) => same(x["course_id"], c["id"]) && staffIds.has(str(x["staff_id"]))) || staffIds.has(str(c["instructor_id"]));
  const graded = (c: Row) => d.items.some((i) => same(i["course_id"], c["id"])) || d.enrolments.some((e) => same(e["course_id"], c["id"]));
  return d.courses.filter((c) => (mine ? listed(c) : graded(c))).sort((a, b) => Number(!d.items.some((i) => same(i["course_id"], a["id"]))) - Number(!d.items.some((i) => same(i["course_id"], b["id"]))) || str(a["title"]).localeCompare(str(b["title"])));
}

export interface Book {
  course: Row;
  scale: Scale;
  pass: number | null;
  categories: Row[];
  items: Row[];
  /** By name, never by mark. */
  students: Row[];
  markOf: (itemId: unknown, personId: unknown) => number | null;
  /** The weighted result on the course's scale. */
  soFar: (personId: unknown) => number | null;
}

export const scaleOf = (course: Row): Scale => (course["grade_scale"] === "twenty" ? "twenty" : course["grade_scale"] === "letters" ? "letters" : "percent");

export function bookOf(d: BookData, courseId: unknown): Book | null {
  const course = d.courses.find((c) => same(c["id"], courseId));
  if (course === undefined) return null;
  const scale = scaleOf(course);
  const pass = num(course["pass_mark"]) ?? (scale === "twenty" ? num(d.settings?.["school_pass"]) : scale === "percent" ? num(d.settings?.["academy_pass"]) : null);
  const categories = d.categories.filter((c) => same(c["course_id"], course["id"])).sort(byPos);
  const items = d.items.filter((i) => same(i["course_id"], course["id"])).sort(byPos);
  const classIds = new Set(d.classes.filter((c) => same(c["course_id"], course["id"])).map((c) => str(c["id"])));
  const ids = new Set<string>([
    ...d.enrolments.filter((e) => same(e["course_id"], course["id"]) && e["state"] !== "ended").map((e) => str(e["person_id"])),
    ...d.members.filter((m) => classIds.has(str(m["class_id"])) && (m["left_on"] === null || m["left_on"] === undefined)).map((m) => str(m["person_id"])),
    ...d.grades.filter((g) => same(g["course_id"], course["id"])).map((g) => str(g["person_id"])),
  ]);
  const students = d.people.filter((p) => ids.has(str(p["id"]))).sort((a, b) => str(a["name"]).localeCompare(str(b["name"])));
  const markOf = (itemId: unknown, personId: unknown) => num(d.grades.find((g) => same(g["grade_item_id"], itemId) && same(g["person_id"], personId))?.["mark"]);
  const cats: BookCategory[] = categories.map((c) => ({ id: str(c["id"]), name: str(c["name"]), weight: num(c["weight"]) }));
  const its: BookItem[] = items.map((i) => ({ id: str(i["id"]), categoryId: i["category_id"] === null || i["category_id"] === undefined ? null : str(i["category_id"]), outOf: num(i["out_of"]) }));
  const soFar = (personId: unknown) => resultOn(resultShare(cats, its, (itemId) => markOf(itemId, personId), scale), scale);
  return { course, scale, pass, categories, items, students, markOf, soFar };
}

/** The scale's chip: "Percent · pass 60", "0–20 · pass 10", "Letters". */
export function scaleWords(book: Pick<Book, "scale" | "pass">, t: T): string {
  if (book.scale === "twenty") return book.pass === null ? t("e15.scaleTwentyNone") : t("e15.scaleTwenty", { pass: book.pass });
  if (book.scale === "letters") return t("e15.scaleLetters");
  return book.pass === null ? t("e15.scalePercentNone") : t("e15.scalePercent", { pass: book.pass });
}

export interface WeightRow {
  /** The category's id; null for one added in the dialog. */
  id: string | null;
  name: string;
  weight: string;
}

export function weightsError(rows: readonly WeightRow[], t: T): string | null {
  const p = weightsProblem(rows.map((r) => ({ name: r.name, weight: r.weight.trim() === "" ? null : Number(r.weight.replace(",", ".")) })));
  if (p === null) return null;
  if (p.kind === "name") return t("e15.w.name");
  if (p.kind === "repeat") return t("e15.w.repeat", { name: p.name });
  if (p.kind === "range") return t("e15.w.range", { name: p.name });
  return t("e15.w.sum", { sum: p.sum });
}

/** Write the categories as the dialog holds them: new ones made, changed ones saved, removed ones (with no items) deleted. */
export async function saveWeights(port: StaffPort, d: BookData, courseId: unknown, rows: readonly WeightRow[], t: T): Promise<void> {
  const problem = weightsError(rows, t);
  if (problem !== null) throw new Error(problem);
  const have = d.categories.filter((c) => same(c["course_id"], courseId));
  for (const c of have) {
    if (rows.some((r) => same(r.id, c["id"]))) continue;
    if (d.items.some((i) => same(i["category_id"], c["id"]))) throw new Error(t("e15.inUse", { name: str(c["name"]) }));
  }
  for (const c of have) if (!rows.some((r) => same(r.id, c["id"]))) await port.remove("grade_categories", c["id"]);
  for (const [i, r] of rows.entries()) {
    const values = { name: r.name.trim().slice(0, 80), weight: Number(r.weight.replace(",", ".")), position: i + 1 };
    const was = r.id === null ? undefined : have.find((c) => same(c["id"], r.id));
    if (was === undefined) await port.create("grade_categories", { course_id: courseId, ...values });
    else if (str(was["name"]) !== values.name || num(was["weight"]) !== values.weight || num(was["position"]) !== values.position) await port.update("grade_categories", was["id"], values);
  }
}

export interface ItemInput {
  title: string;
  categoryId: string | null;
  outOf: string;
}

/** An item for marks given on paper: typed in the gradebook, last in its order. */
export async function addItem(port: StaffPort, d: BookData, courseId: unknown, v: ItemInput, t: T): Promise<Row> {
  const title = v.title.trim();
  if (title === "") throw new Error(t("e15.needTitle"));
  const outOf = Number(v.outOf.replace(",", "."));
  if (!Number.isFinite(outOf) || outOf <= 0 || outOf > 100000) throw new Error(t("e15.badOutOf"));
  const position = d.items.filter((i) => same(i["course_id"], courseId)).reduce((m, i) => Math.max(m, num(i["position"]) ?? 0), 0) + 1;
  return port.create("grade_items", { course_id: courseId, category_id: v.categoryId, title: title.slice(0, 140), out_of: outOf, position, typed: true });
}

/** Typed marks, by `item/person`: a mark, or "" to clear one. */
export type MarkEdits = Record<string, string>;
export const cellKey = (itemId: unknown, personId: unknown) => `${str(itemId)}/${str(personId)}`;

/**
 * Save the typed marks: each checked against what its item is out of, then written as the person who typed it, shown
 * to the student at once (the comp draws no release step for a paper mark). Only typed items take a mark here.
 */
export async function saveMarks(port: StaffPort, d: BookData, book: Book, edits: MarkEdits, at: string, t: T): Promise<number> {
  const plan: { item: Row; person: Row; mark: number | null }[] = [];
  for (const [key, text] of Object.entries(edits)) {
    const [itemId, personId] = key.split("/");
    const item = book.items.find((i) => same(i["id"], itemId));
    const person = book.students.find((p) => same(p["id"], personId));
    if (item === undefined || person === undefined || item["typed"] !== true) continue;
    const max = num(item["out_of"]) ?? scaleTop(book.scale);
    const parsed = parseMark(text, max);
    if (!parsed.ok) throw new Error(t("e15.badMark", { name: str(person["name"]), item: str(item["title"]), max }));
    if (parsed.mark === book.markOf(item["id"], person["id"])) continue;
    plan.push({ item, person, mark: parsed.mark });
  }
  const me = port.me();
  for (const p of plan) {
    const was = d.grades.find((g) => same(g["grade_item_id"], p.item["id"]) && same(g["person_id"], p.person["id"]));
    const values = { mark: p.mark, graded_by: me.id, graded_at: at, released: p.mark !== null };
    if (was === undefined) await port.create("grades", { grade_item_id: p.item["id"], course_id: book.course["id"], person_id: p.person["id"], ...values });
    else await port.update("grades", was["id"], values);
  }
  return plan.length;
}

const markText = (m: number | null) => (m === null ? "" : String(m));

export default function Gradebook({ port, preload, dialog: startDialog = null, courseId: startCourse = null }: ScreenProps & { preload?: BookData; dialog?: "weights" | "item" | null; courseId?: string | null }) {
  const { t } = useI18n();
  const [d, setD] = useState<BookData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [courseId, setCourseId] = useState<string | null>(startCourse);
  const [dialog, setDialog] = useState(startDialog);
  const [edits, setEdits] = useState<MarkEdits>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = () => {
    setError(null);
    loadBook(port)
      .then((x) => {
        setD(x);
        setEdits({});
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("staffnav.gradebook");
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;

  const me = port.me();
  const courses = coursesFor(d, me);
  const book = bookOf(d, courseId ?? courses[0]?.["id"]);
  if (book === null) return <Page title={title}>{<Note>{t("e15.noCourses")}</Note>}</Page>;
  const picker = <Picker label={t("e15.course")} value={str(book.course["id"])} options={courses.map((c) => ({ key: str(c["id"]), label: str(c["title"]) }))} onPick={(k) => (setCourseId(k), setEdits({}), setProblem(null))} />;
  const canItem = me.can("grade_items", "create");
  const canWeights = me.can("grade_categories", "update");
  const canMark = me.can("grades", "create") && me.can("grades", "update");
  const typed = book.items.filter((i) => i["typed"] === true);
  const dirty = Object.keys(edits).length > 0;

  const weightsLine = (
    <p className="tiny">
      {book.categories.length === 0 ? t("e15.noWeights") : book.categories.map((c, i) => (
        <span key={str(c["id"])}>
          {i > 0 ? " · " : ""}
          {str(c["name"])} <Mono>{`${num(c["weight"]) ?? 0}%`}</Mono>
        </span>
      ))}
      {canWeights ? (
        <>
          {" · "}
          <button type="button" className="link" onClick={() => setDialog("weights")}>
            {t("e15.changeWeights")}
          </button>
        </>
      ) : null}
    </p>
  );

  const cell = (item: Row, person: Row) => {
    const m = book.markOf(item["id"], person["id"]);
    if (item["typed"] === true && canMark) {
      const key = cellKey(item["id"], person["id"]);
      return (
        <input
          className="in m"
          inputMode="decimal"
          aria-label={t("e15.markOf", { name: str(person["name"]), item: str(item["title"]) })}
          style={{ width: 60, minHeight: 32 }}
          value={edits[key] ?? markText(m)}
          onChange={(e) => {
            const next = { ...edits };
            if (e.target.value === markText(m)) delete next[key];
            else next[key] = e.target.value;
            setEdits(next);
          }}
        />
      );
    }
    return m === null ? <span className="tiny">—</span> : <Mono>{String(m)}</Mono>;
  };

  const table =
    book.items.length === 0 ? (
      <p className="sub">{t("e15.noItems")}</p>
    ) : (
      <Table
        label={title}
        cols={[t("e15.student"), ...book.items.map((i) => str(i["title"])), <span title={t("e15.soFarHelp")}>{t("e15.soFar")}</span>]}
        rowKey={(i) => str(book.students[i]!["id"])}
        rows={book.students.map((p) => {
          const r = book.soFar(p["id"]);
          return [<b>{str(p["name"])}</b>, ...book.items.map((i) => cell(i, p)), r === null ? <span className="tiny">—</span> : <Mono>{book.scale === "twenty" ? String(r) : `${r}%`}</Mono>];
        })}
      />
    );

  return (
    <Page
      title={title}
      picker={picker}
      actions={
        canItem ? (
          <Btn small icon="plus" onClick={() => setDialog("item")}>
            {t("e15.addItem")}
          </Btn>
        ) : undefined
      }
    >
      <Card title={str(book.course["title"])} right={<Chip>{scaleWords(book, t)}</Chip>}>
        {weightsLine}
        {table}
        <p className="tiny">{t("e15.byName")}</p>
        {typed.length > 0 && canMark ? (
          <div className="row wrap">
            <p className="tiny grow">{t(typed.length === 1 ? "e15.paperOne" : "e15.paperMany", { items: typed.map((i) => str(i["title"]).replace(/\s*\(paper\)$/, "")).join(", ") })}</p>
            {dirty ? (
              <Btn
                kind="primary"
                small
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  setProblem(null);
                  saveMarks(port, d, book, edits, new Date().toISOString(), t)
                    .then((n) => {
                      say(t("e15.marksSaved", { n }));
                      load();
                    })
                    .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                    .finally(() => setBusy(false));
                }}
              >
                {t("e15.saveMarks")}
              </Btn>
            ) : null}
          </div>
        ) : null}
        {problem !== null ? (
          <Note tone="t-danger" icon="circle-alert">
            {problem}
          </Note>
        ) : null}
      </Card>
      {dialog === "weights" ? <WeightsDialog port={port} d={d} book={book} onClose={() => setDialog(null)} onDone={load} /> : null}
      {dialog === "item" ? <ItemDialog port={port} d={d} book={book} onClose={() => setDialog(null)} onDone={load} /> : null}
    </Page>
  );
}

function WeightsDialog({ port, d, book, onClose, onDone }: { port: StaffPort; d: BookData; book: Book; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [rows, setRows] = useState<WeightRow[]>(book.categories.map((c) => ({ id: str(c["id"]), name: str(c["name"]), weight: str(num(c["weight"]) ?? "") })));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sum = Math.round(rows.reduce((a, r) => a + (Number(r.weight.replace(",", ".")) || 0), 0) * 100) / 100;
  const used = (r: WeightRow) => r.id !== null && d.items.some((i) => same(i["category_id"], r.id));
  const set = (i: number, patch: Partial<WeightRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <Dialog
      title={t("e15.weightsTitle")}
      width={520}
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
              setProblem(null);
              saveWeights(port, d, book.course["id"], rows, t)
                .then(() => {
                  say(t("e15.weightsSaved"));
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
      <p className="sub">{t("e15.weightsHelp")}</p>
      {rows.map((r, i) => (
        <div key={r.id ?? `new-${i}`} className="row" style={{ alignItems: "flex-end" }}>
          <div className="grow">
            <Field id={`${id}-n${i}`} label={t("e15.category")}>
              <input id={`${id}-n${i}`} className="in" maxLength={80} value={r.name} onChange={(e) => set(i, { name: e.target.value })} />
            </Field>
          </div>
          <div style={{ width: 110 }}>
            <Field id={`${id}-w${i}`} label={t("e15.weight")}>
              <input id={`${id}-w${i}`} className="in m" inputMode="decimal" value={r.weight} onChange={(e) => set(i, { weight: e.target.value })} />
            </Field>
          </div>
          <IconBtn icon="x" kind="quiet" label={t("e15.remove", { name: r.name || t("e15.category") })} disabled={used(r)} title={used(r) ? t("e15.inUse", { name: r.name }) : undefined} onClick={() => setRows(rows.filter((_, k) => k !== i))} />
        </div>
      ))}
      <div className="row">
        <Btn small kind="quiet" icon="plus" onClick={() => setRows([...rows, { id: null, name: "", weight: "" }])}>
          {t("e15.addCategory")}
        </Btn>
        <span className="grow" />
        <span className="tiny">
          {t("e15.total")} <Mono>{`${sum}%`}</Mono>
        </span>
      </div>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}

function ItemDialog({ port, d, book, onClose, onDone }: { port: StaffPort; d: BookData; book: Book; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [v, setV] = useState<ItemInput>({ title: "", categoryId: str(book.categories[0]?.["id"]) || null, outOf: String(scaleTop(book.scale)) });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog
      title={t("e15.addItem")}
      width={460}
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
              setProblem(null);
              addItem(port, d, book.course["id"], v, t)
                .then((row) => {
                  say(t("e15.itemAdded", { title: str(row["title"]) }));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("e15.addItem")}
          </Btn>
        </>
      }
    >
      <p className="sub">{t("e15.itemHelp")}</p>
      <Field id={`${id}-t`} label={t("e15.itemTitle")}>
        <input id={`${id}-t`} className="in" maxLength={140} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
      </Field>
      <div className="row">
        <div className="grow">
          <Field id={`${id}-c`} label={t("e15.itemCategory")}>
            <select id={`${id}-c`} className="in" value={v.categoryId ?? ""} onChange={(e) => setV({ ...v, categoryId: e.target.value === "" ? null : e.target.value })}>
              {book.categories.map((c) => (
                <option key={str(c["id"])} value={str(c["id"])}>
                  {str(c["name"])}
                </option>
              ))}
              <option value="">{t("e15.noCategory")}</option>
            </select>
          </Field>
        </div>
        <div style={{ width: 110 }}>
          <Field id={`${id}-o`} label={t("e15.outOf")}>
            <input id={`${id}-o`} className="in m" inputMode="decimal" value={v.outOf} onChange={(e) => setV({ ...v, outOf: e.target.value })} />
          </Field>
        </div>
      </div>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}
