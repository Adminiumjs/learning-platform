/**
 * E3 Course outline (teachers, open-teaching instructors, the head, the owner; comp P3 E3 (+1024),
 * `designs/plan-92/build/p3.mjs:48–53`), at `outline/<course>`. The modules and their lessons in order (drag, or the
 * menu's Move up / Move down), each module's release for the picked class; the release mode (per class on a date, drip
 * from enrolment, all at once), prerequisites, and the class's live parts. A lesson opens its editor (E4). The rule is
 * `lib/outline.ts`. Map: `workplan/92-t15a/3-outline.md`.
 */
import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import {
  heldBack,
  lessonIcon,
  liveParts,
  moduleRelease,
  moveWrites,
  nextOpening,
  outlineOf,
  prerequisiteLines,
  prerequisiteProblem,
  releaseMode,
  releaseWrites,
  type OutlineData,
  type ReleaseMode,
} from "../../lib/outline.ts";
import { nowOf } from "../../staff/clock.ts";
import { fmtDay, fmtTime, instantOfWall, wallIn } from "../../staff/format.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { Btn, Card, Chip, Confirm, Dialog, Failed, Field, Icon, IconBtn, Loading, Mono, Note } from "../../staff/parts.tsx";
import { Radio } from "../../staff/picks.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { goStaff, say, useStaff } from "../../staff/state.ts";

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const same = (a: unknown, b: unknown) => str(a) === str(b) && str(a) !== "";

export async function loadOutline(port: StaffPort, courseId: unknown): Promise<OutlineData> {
  const me = port.me();
  const read = (ref: string) => (me.can(ref, "read") ? port.rows(ref) : Promise.resolve([] as Row[]));
  const [courses, modules, lessons, prerequisites, classes, releases, sessions, assignments] = await Promise.all(
    ["courses", "modules", "lessons", "lesson_prerequisites", "classes", "class_releases", "sessions", "assignments"].map(read),
  );
  const course = courses!.find((c) => same(c["id"], courseId));
  if (course === undefined) throw new Error(`no course ${str(courseId)}`);
  const of = (rows: Row[]) => rows.filter((r) => same(r["course_id"], courseId));
  const cls = of(classes!);
  const ids = new Set(cls.map((c) => str(c["id"])));
  return {
    course,
    modules: of(modules!),
    lessons: of(lessons!),
    prerequisites: of(prerequisites!),
    classes: cls,
    releases: releases!.filter((r) => ids.has(str(r["class_id"]))),
    sessions: sessions!.filter((s) => ids.has(str(s["class_id"]))),
    assignments: of(assignments!),
  };
}

/** Add a module at the end. */
export async function addModule(port: StaffPort, d: OutlineData, title: string): Promise<Row> {
  const name = title.trim();
  if (name === "") throw new Error("A module needs a title.");
  const position = d.modules.reduce((m, x) => Math.max(m, Number(x["position"] ?? 0)), 0) + 1;
  return port.create("modules", { course_id: d.course["id"], title: name.slice(0, 140), position });
}

/** Add a lesson at the end of a module (the course's positions run through every module). */
export async function addLesson(port: StaffPort, d: OutlineData, moduleId: unknown, title: string): Promise<Row> {
  const inModule = d.lessons.filter((l) => same(l["module_id"], moduleId));
  const position = (inModule.length > 0 ? Math.max(...inModule.map((l) => Number(l["position"] ?? 0))) : d.lessons.reduce((m, x) => Math.max(m, Number(x["position"] ?? 0)), 0)) + 1;
  return port.create("lessons", { course_id: d.course["id"], module_id: moduleId, title: title.trim().slice(0, 140) || "New lesson", position, kind: "text", preview: false, needs_check: false });
}

/** Move a module or a lesson up or down among its siblings. */
export async function move(port: StaffPort, ref: "modules" | "lessons", siblings: Row[], id: unknown, dir: -1 | 1): Promise<void> {
  for (const w of moveWrites(siblings, id, dir)) await port.update(ref, w.id, { position: w.position });
}

/** Drop a row where another stands: every sibling numbered in the new order (only the changed ones written). */
export async function reorder(port: StaffPort, ref: "modules" | "lessons", siblings: Row[], fromId: unknown, toId: unknown): Promise<void> {
  const list = siblings.slice().sort((a, b) => Number(a["position"] ?? 0) - Number(b["position"] ?? 0));
  const from = list.findIndex((r) => same(r["id"], fromId));
  const to = list.findIndex((r) => same(r["id"], toId));
  if (from < 0 || to < 0 || from === to) return;
  const base = Math.min(...list.map((r) => Number(r["position"] ?? 0)));
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved!);
  for (const [k, r] of list.entries()) if (Number(r["position"]) !== base + k) await port.update(ref, r["id"], { position: base + k });
}

/** Open a module's lessons for a class at a moment (`class_releases`); with no class, the lessons' own date. */
export async function setRelease(port: StaffPort, d: OutlineData, lessons: Row[], classId: string | null, at: string): Promise<void> {
  if (classId === null) {
    for (const l of lessons) if (str(l["opens_at"]) !== at) await port.update("lessons", l["id"], { opens_at: at });
    return;
  }
  const w = releaseWrites(d, lessons, classId, at);
  for (const c of w.create) await port.create("class_releases", c);
  for (const u of w.update) await port.update("class_releases", u.id, { opens_at: u.opens_at });
}

/** The release mode: a drip every N days from enrolment, or none (per class or all at once: the releases say which). */
export const setDrip = (port: StaffPort, course: Row, days: number | null) => port.update("courses", course["id"], { drip_days: days });

/** All at once for a class: every lesson released to it now; the drip off. */
export async function openAll(port: StaffPort, d: OutlineData, classId: string | null, now: string): Promise<void> {
  if (d.course["drip_days"] !== null && d.course["drip_days"] !== undefined) await setDrip(port, d.course, null);
  if (classId !== null) await setRelease(port, d, d.lessons, classId, now);
}

export async function addPrerequisite(port: StaffPort, d: OutlineData, lessonId: unknown, needsId: unknown, t: T): Promise<Row> {
  const problem = prerequisiteProblem(d, lessonId, needsId);
  if (problem !== null) throw new Error(t(`e3.pre.${problem}`));
  return port.create("lesson_prerequisites", { course_id: d.course["id"], lesson_id: lessonId, needs_lesson_id: needsId });
}

/** The class's picker label: the course's title when the class is the course's own term ("B1 Evenings — Term 1"). */
function classLabel(course: Row, c: Row): string {
  return str(course["title"]).startsWith(str(c["name"])) ? str(course["title"]) : str(c["name"]);
}

type Open = { kind: "release"; lessons: Row[]; title: string } | { kind: "module" } | { kind: "lesson"; moduleId: unknown } | { kind: "needs"; lesson: Row } | { kind: "all" } | { kind: "delete"; lesson: Row } | null;

export default function Outline({ port, preload, courseId, classId: startClass, now: at, open: startOpen = null }: ScreenProps & { preload?: OutlineData; courseId?: string; classId?: string; now?: string; open?: Open }) {
  const { t, locale } = useI18n();
  const rest = useStaff((s) => s.rest);
  const id = courseId ?? rest;
  const [d, setD] = useState<OutlineData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [classKey, setClassKey] = useState<string | null>(startClass ?? null);
  const [open, setOpen] = useState<Open>(startOpen);
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ ref: "modules" | "lessons"; id: unknown; siblings: Row[] } | null>(null);
  const me = port.me();
  const zone = port.zone();
  const now = at ?? nowOf(port);
  const load = () => {
    setError(null);
    if (id === null) return;
    loadOutline(port, id)
      .then(setD)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
  }, [port, id]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = t("e3.title");
  if (id === null) return <Page title={title}><Note>{t("e3.pickCourse")}</Note></Page>;
  if (error !== null) return <Page title={title}><Failed message={error} onRetry={load} /></Page>;
  if (d === null) return <Page title={title}><Loading /></Page>;

  const classes = d.classes.slice().sort((a, b) => str(a["name"]).localeCompare(str(b["name"])));
  const cls = classes.find((c) => same(c["id"], classKey)) ?? classes[0] ?? null;
  const classId = cls === null ? null : str(cls["id"]);
  const label = cls === null ? null : classLabel(d.course, cls);
  const canLessons = me.can("lessons", "update");
  const canModules = me.can("modules", "create");
  const canRelease = cls === null ? canLessons : me.can("class_releases", "create");
  const canDrip = me.role === "head" || me.role === "owner" || me.role === "teacher";
  const mode = releaseMode(d, now);
  const outline = outlineOf(d);
  const when = (v: string) => `${fmtDay(v, zone, locale)}, ${fmtTime(v, zone, locale)}`;

  const act = (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    work()
      .then(() => {
        say(done);
        setOpen(null);
        load();
      })
      .catch((e: unknown) => say(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  const dragProps = (ref: "modules" | "lessons", row: Row, siblings: Row[], enabled: boolean) =>
    enabled
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            drag.current = { ref, id: row["id"], siblings };
            e.dataTransfer.effectAllowed = "move";
            e.stopPropagation();
          },
          onDragOver: (e: DragEvent) => {
            if (drag.current?.ref === ref && drag.current.siblings === siblings) e.preventDefault();
          },
          onDrop: (e: DragEvent) => {
            e.preventDefault();
            e.stopPropagation();
            const from = drag.current;
            drag.current = null;
            if (from === null || from.ref !== ref || same(from.id, row["id"])) return;
            act(() => reorder(port, ref, siblings, from.id, row["id"]), t("e3.moved"));
          },
        }
      : {};

  const modulesList = d.modules;
  const outlineCard = (
    <Card
      title={label === null ? t("e3.outline") : t("e3.outlineFor", { class: label })}
      right={
        canModules ? (
          <Btn small icon="plus" onClick={() => setOpen({ kind: "module" })}>
            {t("e3.addModule")}
          </Btn>
        ) : undefined
      }
    >
      {outline.length === 0 ? <p className="tiny">{t("e3.empty")}</p> : null}
      {outline.map(({ module, lessons }) => {
        const r = moduleRelease(d, lessons, classId, now);
        const chip =
          r.kind === "open" ? (
            <Chip tone="t-pos" icon="lock-open">{t("e3.open")}</Chip>
          ) : r.kind === "opens" ? (
            <Chip icon="calendar-clock">{label === null ? t("e3.opensAt", { at: when(r.at) }) : t("e3.opensFor", { class: str(cls!["name"]), at: when(r.at) })}</Chip>
          ) : (
            <Chip icon="calendar-clock">{label === null ? t("e3.notOpen") : t("e3.notReleased", { class: str(cls!["name"]) })}</Chip>
          );
        return (
          <div key={str(module?.["id"] ?? "loose")} className="card pad-s col" style={{ gap: 6 }} {...(module === null ? {} : dragProps("modules", module, modulesList, canModules))}>
            <div className="row">
              <Icon name="grip-vertical" size={16} style={{ color: "var(--fg-subtle)" }} />
              <b className="grow">{module === null ? t("e3.noModule") : str(module["title"])}</b>
              {canRelease ? (
                <button type="button" className="linklike" aria-label={t("e3.setRelease", { module: str(module?.["title"] ?? "") })} onClick={() => setOpen({ kind: "release", lessons, title: str(module?.["title"] ?? t("e3.noModule")) })}>
                  {chip}
                </button>
              ) : (
                chip
              )}
              {module !== null && canModules ? <RowMenu label={t("e3.moduleOptions", { module: str(module["title"]) })} items={[
                { label: t("e3.moveUp"), run: () => act(() => move(port, "modules", modulesList, module["id"], -1), t("e3.moved")) },
                { label: t("e3.moveDown"), run: () => act(() => move(port, "modules", modulesList, module["id"], 1), t("e3.moved")) },
                { label: t("e3.addLesson"), run: () => setOpen({ kind: "lesson", moduleId: module["id"] }) },
              ]} /> : null}
            </div>
            {lessons.map((l) => {
              const kind = lessonIcon(d, l);
              const tag = kind === "timer" ? t("e3.quiz") : kind === "notebook-pen" ? t("e3.assignment") : "";
              return (
                <div key={str(l["id"])} className="row" style={{ paddingInlineStart: 26, fontSize: 13 }} {...dragProps("lessons", l, lessons, canLessons)}>
                  <Icon name="grip-vertical" size={14} style={{ color: "var(--fg-subtle)" }} />
                  <Icon name={kind} size={15} style={{ color: "var(--accent)" }} />
                  <button type="button" className="linklike grow" onClick={() => goStaff("lessonedit", str(l["id"]))}>
                    {str(l["title"])}
                    {tag === "" ? "" : ` · ${tag}`}
                  </button>
                  <RowMenu
                    label={t("e3.lessonOptions", { lesson: str(l["title"]) })}
                    items={[
                      { label: t("e3.edit"), run: () => goStaff("lessonedit", str(l["id"])) },
                      ...(canLessons
                        ? [
                            { label: t("e3.moveUp"), run: () => act(() => move(port, "lessons", lessons, l["id"], -1), t("e3.moved")) },
                            { label: t("e3.moveDown"), run: () => act(() => move(port, "lessons", lessons, l["id"], 1), t("e3.moved")) },
                          ]
                        : []),
                      ...(me.can("lesson_prerequisites", "create") ? [{ label: t("e3.needs"), run: () => setOpen({ kind: "needs", lesson: l }) }] : []),
                      ...(me.can("lessons", "delete") ? [{ label: t("e3.delete"), run: () => setOpen({ kind: "delete", lesson: l }), danger: true }] : []),
                    ]}
                  />
                </div>
              );
            })}
          </div>
        );
      })}
      <p className="tiny">{t("e3.dragHint")}</p>
    </Card>
  );

  const next = classId === null ? null : nextOpening(d, classId, now);
  const drip = d.course["drip_days"];
  const pick = (m: ReleaseMode) => {
    if (m === mode) return;
    if (m === "drip") act(() => setDrip(port, d.course, 7), t("e3.dripOn", { n: 7 }));
    else if (m === "class") act(() => setDrip(port, d.course, null), t("e3.perClassOn"));
    else setOpen({ kind: "all" });
  };
  const parts = liveParts(d, classId, zone);
  const lines = prerequisiteLines(d);
  const releaseCard = (
    <Card title={t("e3.release")}>
      <Radio name="release" checked={mode === "class"} disabled={!canDrip || busy} onChange={() => pick("class")} label={t("e3.perClass")} {...(next !== null && cls !== null ? { sub: t("e3.perClassSub", { class: str(cls["name"]), module: next.module, at: when(next.at) }) } : {})} />
      <Radio name="release" checked={mode === "drip"} disabled={!canDrip || busy} onChange={() => pick("drip")} label={t("e3.drip")} sub={drip !== null && drip !== undefined ? (Number(drip) === 7 ? t("e3.dripWeekly", { course: str(d.course["title"]) }) : t("e3.dripDays", { course: str(d.course["title"]), n: Number(drip) })) : t("e3.dripWhat")} />
      <Radio name="release" checked={mode === "all"} disabled={!canDrip || busy} onChange={() => pick("all")} label={t("e3.all")} />
      <div className="sep" />
      <h2 className="h3">{t("e3.prerequisites")}</h2>
      {lines.length === 0 ? <p className="tiny">{t("e3.noPrerequisites")}</p> : null}
      {lines.map((p) => (
        <div key={str(p.row["id"])} className="row">
          <p className="tiny grow">{t("e3.needsLine", { lesson: p.lesson, needs: p.needs })}</p>
          {me.can("lesson_prerequisites", "delete") ? <IconBtn icon="x" kind="quiet" label={t("e3.removeNeeds", { lesson: p.lesson, needs: p.needs })} onClick={() => act(() => port.remove("lesson_prerequisites", p.row["id"]), t("e3.needsRemoved"))} /> : null}
        </div>
      ))}
      <h2 className="h3">{t("e3.live")}</h2>
      <p className="tiny">
        {parts === null ? (
          t("e3.noLive")
        ) : (
          <>
            {t("e3.sessions", { from: parts.from, to: parts.to, days: parts.days.join(t("e3.and")) })} <Mono>{`${parts.start}–${parts.end}`}</Mono>
          </>
        )}
      </p>
    </Card>
  );

  return (
    <Page
      title={title}
      sub={str(d.course["title"])}
      picker={classes.length > 0 ? <Picker label={t("e3.class")} value={classId ?? ""} options={classes.map((c) => ({ key: str(c["id"]), label: classLabel(d.course, c) }))} onPick={setClassKey} /> : undefined}
      actions={
        <Btn small icon="book-open" onClick={() => goStaff("courses", str(d.course["id"]))}>
          {t("e3.back")}
        </Btn>
      }
    >
      <div className="s-cols r15">
        {outlineCard}
        {releaseCard}
      </div>
      {open?.kind === "module" ? <NameDialog title={t("e3.addModule")} label={t("e3.moduleTitle")} busy={busy} onClose={() => setOpen(null)} onSave={(name) => act(() => addModule(port, d, name), t("e3.moduleAdded", { module: name.trim() }))} /> : null}
      {open?.kind === "lesson" ? (
        <NameDialog
          title={t("e3.addLesson")}
          label={t("e3.lessonTitle")}
          busy={busy}
          onClose={() => setOpen(null)}
          onSave={(name) => {
            setBusy(true);
            addLesson(port, d, open.moduleId, name)
              .then((row) => goStaff("lessonedit", str(row["id"])))
              .catch((e: unknown) => say(e instanceof Error ? e.message : String(e)))
              .finally(() => setBusy(false));
          }}
        />
      ) : null}
      {open?.kind === "release" ? (
        <ReleaseDialog
          title={open.title}
          className={cls === null ? null : str(cls["name"])}
          lessons={open.lessons}
          current={open.lessons.map((l) => (classId === null ? str(l["opens_at"]) : str(d.releases.find((r) => same(r["class_id"], classId) && same(r["lesson_id"], l["id"]))?.["opens_at"]))).filter((v) => v !== "").sort().pop() ?? null}
          zone={zone}
          now={now}
          busy={busy}
          onClose={() => setOpen(null)}
          onSave={(at2) => act(() => setRelease(port, d, open.lessons, classId, at2), t("e3.releaseSaved", { module: open.title }))}
        />
      ) : null}
      {open?.kind === "needs" ? (
        <NeedsDialog
          lesson={open.lesson}
          lessons={d.lessons.filter((l) => !same(l["id"], open.lesson["id"]))}
          busy={busy}
          onClose={() => setOpen(null)}
          onSave={(needs) => act(() => addPrerequisite(port, d, open.lesson["id"], needs, t), t("e3.needsAdded"))}
        />
      ) : null}
      {open?.kind === "all" ? (
        <Confirm title={t("e3.allTitle", { class: str(cls?.["name"] ?? "") })} confirm={t("e3.allConfirm")} busy={busy} onCancel={() => setOpen(null)} onConfirm={() => act(() => openAll(port, d, classId, now), t("e3.allDone"))}>
          <p className="sub">{t("e3.allSub")}</p>
        </Confirm>
      ) : null}
      {open?.kind === "delete" ? (
        <Confirm title={t("e3.deleteTitle", { lesson: str(open.lesson["title"]) })} confirm={t("e3.delete")} danger busy={busy} onCancel={() => setOpen(null)} onConfirm={() => act(() => port.remove("lessons", open.lesson["id"]), t("e3.deleted"))}>
          <p className="sub">{t("e3.deleteSub")}</p>
        </Confirm>
      ) : null}
    </Page>
  );
}

/** A row's "…" menu: a button that opens a short list of actions (the comps' `ibtn('ellipsis')`). */
function RowMenu({ label, items }: { label: string; items: { label: string; run: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent | MouseEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("mousedown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("mousedown", close);
    };
  }, [open]);
  if (items.length === 0) return null;
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <IconBtn icon="ellipsis" kind="quiet" label={label} aria-haspopup="menu" aria-expanded={open} className="btn btn-q btn-sm" onClick={() => setOpen(!open)} />
      {open ? (
        <ul role="menu" aria-label={label} className="card" style={{ position: "absolute", insetInlineEnd: 0, top: "calc(100% + 4px)", zIndex: 30, minWidth: 200, padding: 6, listStyle: "none", margin: 0 }}>
          {items.map((i) => (
            <li key={i.label} role="none">
              <button
                type="button"
                role="menuitem"
                className="s-item linklike"
                style={{ width: "100%", ...(i.danger === true ? { color: "var(--danger)" } : {}) }}
                onClick={() => {
                  setOpen(false);
                  i.run();
                }}
              >
                {i.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function NameDialog({ title, label, busy, onClose, onSave }: { title: string; label: string; busy: boolean; onClose: () => void; onSave: (name: string) => void }) {
  const { t } = useI18n();
  const id = useId();
  const [name, setName] = useState("");
  return (
    <Dialog
      title={title}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn kind="primary" disabled={busy || name.trim() === ""} onClick={() => onSave(name)}>
            {t("e3.add")}
          </Btn>
        </>
      }
    >
      <Field id={id} label={label}>
        <input id={id} className="in" maxLength={140} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
    </Dialog>
  );
}

function ReleaseDialog({ title, className, lessons, current, zone, now, busy, onClose, onSave }: { title: string; className: string | null; lessons: Row[]; current: string | null; zone: string; now: string; busy: boolean; onClose: () => void; onSave: (at: string) => void }) {
  const { t, locale } = useI18n();
  const id = useId();
  const [wall, setWall] = useState(current === null ? "" : wallIn(current, zone));
  const at = instantOfWall(wall, zone);
  const held = at === null ? [] : heldBack(lessons, at);
  return (
    <Dialog
      title={className === null ? t("e3.releaseTitleCourse", { module: title }) : t("e3.releaseTitle", { module: title, class: className })}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn icon="lock-open" disabled={busy} onClick={() => onSave(now)}>
            {t("e3.openNow")}
          </Btn>
          <Btn kind="primary" disabled={busy || at === null} onClick={() => at !== null && onSave(at)}>
            {t("e2.save")}
          </Btn>
        </>
      }
    >
      <Field id={id} label={t("e3.opensOn")} hint={t("e3.zone", { zone })}>
        <input id={id} type="datetime-local" className="in m" value={wall} onChange={(e) => setWall(e.target.value)} />
      </Field>
      {held.length > 0 ? (
        <Note tone="t-warn" icon="calendar-clock">
          {t("e3.heldBack", { n: held.length, at: `${fmtDay(String(held[0]!["opens_at"]), zone, locale)}, ${fmtTime(String(held[0]!["opens_at"]), zone, locale)}` })}
        </Note>
      ) : null}
      <p className="tiny">{t("e3.lessonsIn", { n: lessons.length })}</p>
    </Dialog>
  );
}

function NeedsDialog({ lesson, lessons, busy, onClose, onSave }: { lesson: Row; lessons: Row[]; busy: boolean; onClose: () => void; onSave: (needs: unknown) => void }): ReactNode {
  const { t } = useI18n();
  const id = useId();
  const [needs, setNeeds] = useState<string>(str(lessons[0]?.["id"] ?? ""));
  return (
    <Dialog
      title={t("e3.needsTitle", { lesson: str(lesson["title"]) })}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn kind="primary" disabled={busy || needs === ""} onClick={() => onSave(Number(needs))}>
            {t("e3.add")}
          </Btn>
        </>
      }
    >
      <Field id={id} label={t("e3.needsLabel")}>
        <select id={id} className="in" value={needs} onChange={(e) => setNeeds(e.target.value)}>
          {lessons.map((l) => (
            <option key={str(l["id"])} value={str(l["id"])}>
              {str(l["title"])}
            </option>
          ))}
        </select>
      </Field>
      <p className="tiny">{t("e3.needsSub")}</p>
    </Dialog>
  );
}
