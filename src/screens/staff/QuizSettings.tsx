/**
 * E5 Quiz (teachers, open-teaching instructors, the head, the owner; comp P3 E5 (+1024),
 * `designs/plan-92/build/p3.mjs:62–70`), at `quiz-settings/<assignment>` from E4. The quiz's settings on its host row
 * (attempts, time limit, opens, closes, when answers show), the students' extra time, the questions and key in the
 * Forms builder (CR-FORMS-3, a new quiz made from the lesson and linked on the way back), "open now" for the live class
 * (LA2), and the lock once students have started (LA4), with Forms' own copy to change them. The rule is `lib/quiz.ts`.
 * Map: `workplan/92-t15a/5-quiz.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { EXTRA_TIME, extraTimeOf, formsAddress, fromPath, isFormKey, isLocked, quizPatch, REVEALS, startedBy, type QuizForm } from "../../lib/quiz.ts";
import { nowOf } from "../../staff/clock.ts";
import { fmtDay, fmtTime, instantOfWall, wallIn } from "../../staff/format.ts";
import { Page } from "../../staff/Frame.tsx";
import { Avatar, Btn, Card, Chip, Dialog, Failed, Field, Icon, IconBtn, Loading, Note } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { goStaff, say, useStaff } from "../../staff/state.ts";
import { APP_KEY } from "../../surface-nav.ts";

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const same = (a: unknown, b: unknown) => str(a) === str(b) && str(a) !== "";

export interface QuizData {
  assignment: Row;
  lesson: Row | null;
  module: Row | null;
  course: Row | null;
  classes: Row[];
  members: Row[];
  people: Row[];
  attempts: Row[];
}

export async function loadQuiz(port: StaffPort, assignmentId: unknown): Promise<QuizData> {
  const me = port.me();
  const read = (ref: string) => (me.can(ref, "read") ? port.rows(ref) : Promise.resolve([] as Row[]));
  const [assignments, lessons, modules, courses, classes, members, people, attempts] = await Promise.all(
    ["assignments", "lessons", "modules", "courses", "classes", "class_members", "people", "attempts"].map(read),
  );
  const assignment = assignments!.find((a) => same(a["id"], assignmentId));
  if (assignment === undefined) throw new Error(`no quiz ${str(assignmentId)}`);
  const lesson = lessons!.find((l) => same(l["id"], assignment["lesson_id"])) ?? null;
  const cls = classes!.filter((c) => same(c["course_id"], assignment["course_id"]));
  return {
    assignment,
    lesson,
    module: lesson === null ? null : (modules!.find((m) => same(m["id"], lesson["module_id"])) ?? null),
    course: courses!.find((c) => same(c["id"], assignment["course_id"])) ?? null,
    classes: cls,
    members: members!.filter((m) => cls.some((c) => same(c["id"], m["class_id"]))),
    people: people!,
    attempts: attempts!.filter((a) => same(a["assignment_id"], assignmentId)),
  };
}

/** Save the settings: attempts, time limit, window and reveal stay changeable after the lock (LA4 locks questions and key only). */
export async function saveQuiz(port: StaffPort, assignment: Row, form: QuizForm, t: T): Promise<Row> {
  const zone = port.zone();
  const patch = quizPatch(form, (wall) => instantOfWall(wall, zone));
  if (typeof patch === "string") throw new Error(t(`e5.p.${patch}`));
  return port.update("assignments", assignment["id"], patch);
}

/** Open the quiz now, for the live class (LA2's staff "open now"): it opens before its own date. */
export const openNow = (port: StaffPort, assignment: Row, now: string) => port.update("assignments", assignment["id"], { opened_live_at: now });

/** A student's extra time, on their class place (0 takes it away). */
export const setExtraTime = (port: StaffPort, member: Row, percent: number) => port.update("class_members", member["id"], { extra_time: percent === 0 ? null : percent });

/** Link the quiz Forms made (CR-FORMS-3's `form=<key>`) to the lesson's host row. A teacher's new quiz waits on LA34. */
export async function linkForm(port: StaffPort, assignment: Row, key: string, t: T): Promise<Row> {
  if (!isFormKey(key)) throw new Error(t("e5.badKey"));
  return port.update("assignments", assignment["id"], { form_id: key.toLowerCase() });
}

/** "B1 Evenings — Term 1 › Unit 4 › Unit 4 check": what Forms' banner names. */
export function contextOf(d: QuizData): string {
  return [str(d.course?.["title"]), str(d.module?.["title"]).split(" · ")[0], str(d.assignment["title"])].filter((x) => x !== "").join(" › ");
}

export default function QuizSettings({ port, preload, assignmentId, now: at, dialog: startDialog = false }: ScreenProps & { preload?: QuizData; assignmentId?: string; now?: string; dialog?: boolean }) {
  const { t, locale } = useI18n();
  const id = useId();
  const rest = useStaff((s) => s.rest);
  const which = assignmentId ?? rest;
  const zone = port.zone();
  const [d, setD] = useState<QuizData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<QuizForm | null>(() => (preload === undefined ? null : formOf(preload.assignment)));
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(startDialog);
  // A quiz key Forms handed back in the address (CR-FORMS-3): offered, linked only on the teacher's click (T19b A10).
  const [offered, setOffered] = useState<string | null>(null);
  const me = port.me();
  const now = at ?? nowOf(port);
  function formOf(a: Row): QuizForm {
    return {
    attempts: str(a["attempts"] ?? 1),
    minutes: str(a["minutes"]),
    opens: a["opens_at"] ? wallIn(str(a["opens_at"]), zone) : "",
    closes: a["due_at"] ? wallIn(str(a["due_at"]), zone) : "",
    reveal: (str(a["reveal"]) || "after_close") as QuizForm["reveal"],
    };
  }
  const load = () => {
    setError(null);
    if (which === null) return;
    loadQuiz(port, which)
      .then((x) => {
        setD(x);
        setForm(formOf(x.assignment));
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    else setForm(formOf(preload.assignment));
  }, [port, which]); // eslint-disable-line react-hooks/exhaustive-deps
  // Back from Forms with a new quiz's key (CR-FORMS-3): take the key out of the address and offer it. Anyone can send a
  // teacher a link that carries one, so nothing is linked until the teacher says so (T19b A10, LA37).
  useEffect(() => {
    if (d === null || typeof location === "undefined") return;
    const key = new URLSearchParams(location.search).get("form");
    if (key === null) return;
    history.replaceState(null, "", `${location.pathname}${location.hash}`);
    if (!same(key, d.assignment["form_id"]) && isFormKey(key)) setOffered(key);
  }, [d === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = t("e5.title");
  if (which === null) return <Page title={title}><Note>{t("e5.pick")}</Note></Page>;
  if (error !== null) return <Page title={title}><Failed message={error} onRetry={load} /></Page>;
  if (d === null || form === null) return <Page title={title}><Loading /></Page>;

  const a = d.assignment;
  const can = me.can("assignments", "update");
  const canExtra = me.can("class_members", "update");
  const locked = isLocked(a, d.attempts);
  const started = startedBy(d.attempts);
  const extra = extraTimeOf(d.members, d.classes, d.people);
  const place = d.lesson === null ? null : { module: str(d.module?.["title"]).split(" · ")[0], n: 0 };
  const forms = formsAddress(a, fromPath(APP_KEY, a["id"]), contextOf(d));
  const live = a["opened_live_at"] !== null && a["opened_live_at"] !== undefined && str(a["opened_live_at"]) <= now;
  function act(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    work()
      .then(() => {
        say(done);
        load();
      })
      .catch((e: unknown) => say(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  }
  const field = (k: "attempts" | "minutes", label: string) => (
    <Field id={`${id}-${k}`} label={label}>
      <input id={`${id}-${k}`} className="in m" inputMode="numeric" value={form[k]} disabled={!can} onChange={(e) => setForm({ ...form, [k]: e.target.value.replace(/\D/g, "") })} />
    </Field>
  );
  const when = (k: "opens" | "closes", label: string) => (
    <Field id={`${id}-${k}`} label={label}>
      <input id={`${id}-${k}`} type="datetime-local" className="in m" value={form[k]} disabled={!can} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </Field>
  );

  const settings = (
    <Card title={t("e5.settings", { quiz: str(a["title"]) })}>
      <div className="s-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        {field("attempts", t("e5.attempts"))}
        {field("minutes", t("e5.minutes"))}
        {when("opens", t("e5.opens"))}
        {when("closes", t("e5.closes"))}
      </div>
      <Field id={`${id}-rv`} label={t("e5.reveal")}>
        <select id={`${id}-rv`} className="in" value={form.reveal} disabled={!can} onChange={(e) => setForm({ ...form, reveal: e.target.value as QuizForm["reveal"] })}>
          {REVEALS.map((r) => (
            <option key={r} value={r}>
              {t(`e5.rv.${r}`)}
            </option>
          ))}
        </select>
      </Field>
      <div className="col" style={{ gap: 6 }}>
        <span className="lbl">{t("e5.extra")}</span>
        {extra.length === 0 ? <p className="tiny">{t("e5.noExtra")}</p> : null}
        {extra.map((x) => (
          <div key={str(x.member["id"])} className="row card pad-s">
            <Avatar name={x.name} size={26} />
            <span className="grow">
              {x.name} <span className="tiny">({x.className})</span>
            </span>
            <Chip tone="t-acc">{`+${x.percent}%`}</Chip>
            {canExtra ? <IconBtn icon="x" kind="quiet" className="btn btn-q btn-sm" label={t("e5.removeExtra", { name: x.name })} onClick={() => act(() => setExtraTime(port, x.member, 0), t("e5.extraRemoved", { name: x.name }))} /> : null}
          </div>
        ))}
        {canExtra && d.members.length > 0 ? (
          <Btn small kind="quiet" icon="plus" onClick={() => setAdding(true)}>
            {t("e5.addStudent")}
          </Btn>
        ) : null}
      </div>
      <div className="row wrap">
        <a className="btn btn-sm" href={forms} target="_top">
          <Icon name="external-link" size={16} />
          <span>{d.assignment["form_id"] ? t("e5.openForms") : t("e5.makeQuiz")}</span>
        </a>
        <span className="grow" />
        {live ? (
          <Chip tone="t-pos" icon="play">{t("e5.isOpen")}</Chip>
        ) : (
          <Btn small icon="play" disabled={!can || busy} onClick={() => act(() => openNow(port, a, now), t("e5.opened"))}>
            {t("e5.openNow")}
          </Btn>
        )}
      </div>
      {can ? (
        <div className="row">
          <Btn
            kind="primary"
            small
            disabled={busy}
            onClick={() => act(() => saveQuiz(port, a, form, t), t("e5.saved"))}
          >
            {t("e2.save")}
          </Btn>
          {a["opens_at"] ? <span className="tiny">{t("e5.window", { opens: `${fmtDay(str(a["opens_at"]), zone, locale)}, ${fmtTime(str(a["opens_at"]), zone, locale)}` })}</span> : null}
        </div>
      ) : null}
    </Card>
  );

  const lockCard = (
    <Card>
      {locked ? (
        <>
          <Note tone="t-warn" icon="lock">
            <b>{started === 1 ? t("e5.lockedOne") : t("e5.locked", { n: started })}</b> {t("e5.lockedCopy")}
          </Note>
          <a className="btn btn-sm" href={forms} target="_top">
            <Icon name="copy" size={16} />
            <span>{t("e5.copy")}</span>
          </a>
          <p className="tiny">{t("e5.stillChange")}</p>
        </>
      ) : (
        <>
          <Note tone="t-info" icon="info">
            {t("e5.notLocked")}
          </Note>
          <p className="tiny">{t("e5.stillChange")}</p>
        </>
      )}
    </Card>
  );

  return (
    <Page
      title={title}
      sub={place === null ? str(d.course?.["title"]) : str(d.lesson?.["title"]) === "" ? place.module : t("e5.sub", { module: place.module, lesson: str(d.lesson?.["title"]) })}
      actions={
        d.lesson !== null ? (
          <Btn small icon="file-text" onClick={() => goStaff("lessonedit", str(d.lesson!["id"]))}>
            {t("e5.lesson")}
          </Btn>
        ) : undefined
      }
    >
      {offered !== null && can ? (
        <Card>
          <Note tone="t-info" icon="link">
            {t("e5.offered", { key: offered.slice(0, 8) })}
          </Note>
          <div className="row">
            <Btn
              kind="primary"
              small
              disabled={busy}
              onClick={() => {
                const key = offered;
                setOffered(null);
                act(() => linkForm(port, a, key, t), t("e5.linked"));
              }}
            >
              {t("e5.link")}
            </Btn>
            <Btn kind="quiet" small onClick={() => setOffered(null)}>
              {t("staff.cancel")}
            </Btn>
          </div>
        </Card>
      ) : null}
      <div className="s-cols r15">
        {settings}
        {lockCard}
      </div>
      {adding ? (
        <ExtraDialog
          d={d}
          busy={busy}
          onClose={() => setAdding(false)}
          onSave={(member, percent) => {
            setAdding(false);
            act(() => setExtraTime(port, member, percent), t("e5.extraAdded"));
          }}
        />
      ) : null}
    </Page>
  );
}

function ExtraDialog({ d, busy, onClose, onSave }: { d: QuizData; busy: boolean; onClose: () => void; onSave: (member: Row, percent: number) => void }) {
  const { t } = useI18n();
  const id = useId();
  const options = d.members
    .filter((m) => m["left_on"] === null || m["left_on"] === undefined)
    .map((m) => ({ m, name: str(d.people.find((p) => same(p["id"], m["person_id"]))?.["name"]), cls: str(d.classes.find((c) => same(c["id"], m["class_id"]))?.["name"]) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const [pick, setPick] = useState(str(options[0]?.m["id"] ?? ""));
  const [percent, setPercent] = useState<number>(25);
  const member = options.find((o) => same(o.m["id"], pick))?.m ?? null;
  return (
    <Dialog
      title={t("e5.addStudent")}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn kind="primary" disabled={busy || member === null} onClick={() => member !== null && onSave(member, percent)}>
            {t("e3.add")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-s`} label={t("e5.student")}>
        <select id={`${id}-s`} className="in" value={pick} onChange={(e) => setPick(e.target.value)}>
          {options.map((o) => (
            <option key={str(o.m["id"])} value={str(o.m["id"])}>
              {o.name} · {o.cls}
            </option>
          ))}
        </select>
      </Field>
      <Field id={`${id}-p`} label={t("e5.share")}>
        <select id={`${id}-p`} className="in m" value={String(percent)} onChange={(e) => setPercent(Number(e.target.value))}>
          {EXTRA_TIME.map((p) => (
            <option key={p} value={String(p)}>{`+${p}%`}</option>
          ))}
        </select>
      </Field>
      <p className="tiny">{t("e5.extraSub")}</p>
    </Dialog>
  );
}
