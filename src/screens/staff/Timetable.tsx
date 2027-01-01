/**
 * O2 Terms and timetable (the office, the head, the owner; comp P4 O2 and its change sheet, `designs/plan-92/build/
 * p4.mjs:29–34`). The term with its breaks and public holidays (pasted from the official list, dates only, D26);
 * the weekly slots with room or meeting link; one-off changes: cancel the day, another room, a substitute. The
 * e-mail to students and guardians is LA19's. Map: `workplan/92-t16/11-o2.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Radio } from "../../components/ui.tsx";
import { useI18n, type T } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/messages.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { fmtDay } from "../../staff/format.ts";
import {
  Btn,
  Card,
  Chip,
  Dialog,
  Failed,
  Field,
  Loading,
  Note,
  NotYet,
  Sheet,
  Table,
} from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { currentTerm } from "../../staff/terms.ts";
import { say } from "../../staff/state.ts";
import { NoTerms } from "./NoTerms.tsx";

export interface TimetableData {
  terms: Row[];
  breaks: Row[];
  classes: Row[];
  slots: Row[];
  changes: Row[];
  staff: Row[];
  classStaff: Row[];
  courses: Row[];
}
export async function loadTimetable(port: StaffPort): Promise<TimetableData> {
  const [terms, breaks, classes, slots, changes, staff, classStaff, courses] =
    await Promise.all(
      [
        "terms",
        "term_breaks",
        "classes",
        "timetable_slots",
        "timetable_changes",
        "staff",
        "class_staff",
        "courses",
      ].map((r) => port.rows(r)),
    );
  return {
    terms: terms!,
    breaks: breaks!,
    classes: classes!,
    slots: slots!,
    changes: changes!,
    staff: staff!,
    classStaff: classStaff!,
    courses: courses!,
  };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
/** A calendar day as YYYY-MM-DD, whether an engine hands back a day or a midnight instant. */
const dayOf = (v: unknown) => str(v).slice(0, 10);
const byId = (rows: Row[], id: unknown) =>
  rows.find((r) => str(r["id"]) === str(id));
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const dayKey = (iso: string) =>
  DAYS[(new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7]!;

/** Whole weeks a term spans, as the comp counts them. */
export const weeksOf = (term: Row) =>
  Math.round(
    (Date.parse(`${dayOf(term["ends_on"])}T12:00:00Z`) -
      Date.parse(`${dayOf(term["starts_on"])}T12:00:00Z`)) /
      (7 * 864e5),
  );

/** A term's breaks and holidays: its own, and unattached ones that start in it or before the next term. */
export function breaksOf(d: TimetableData, term: Row) {
  const next = d.terms
    .map((x) => dayOf(x["starts_on"]))
    .filter((s) => s > dayOf(term["starts_on"]))
    .sort()[0];
  const mine = d.breaks.filter(
    (b) =>
      str(b["term_id"]) === str(term["id"]) ||
      ((b["term_id"] === null || b["term_id"] === undefined) &&
        dayOf(b["from_on"]) >= dayOf(term["starts_on"]) &&
        (next === undefined || dayOf(b["from_on"]) < next)),
  );
  const byDay = (a: Row, b: Row) =>
    dayOf(a["from_on"]).localeCompare(dayOf(b["from_on"]));
  return {
    breaks: mine.filter((b) => b["kind"] === "break").sort(byDay),
    holidays: mine.filter((b) => b["kind"] === "holiday").sort(byDay),
  };
}

/** Lines of an official list, "YYYY-MM-DD name": the dates and their names, nothing else (D26). Others are returned. */
export function parseHolidays(text: string): {
  days: { on: string; name: string }[];
  skipped: string[];
} {
  const days: { on: string; name: string }[] = [];
  const skipped: string[] = [];
  for (const line of text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== "")) {
    const m = /^(\d{4}-\d{2}-\d{2})\s*[-–:]?\s*(.*)$/.exec(line);
    if (m === null || Number.isNaN(Date.parse(`${m[1]}T00:00:00Z`)))
      skipped.push(line);
    else days.push({ on: m[1]!, name: (m[2] ?? "").slice(0, 80) || m[1]! });
  }
  return { days, skipped };
}
export async function addHolidays(
  port: StaffPort,
  d: TimetableData,
  term: Row,
  text: string,
  t: T,
): Promise<{ added: number; skipped: string[] }> {
  const { days, skipped } = parseHolidays(text);
  if (days.length === 0) throw new Error(t("o2.noDates"));
  let added = 0;
  for (const h of days) {
    if (
      d.breaks.some(
        (b) => b["kind"] === "holiday" && dayOf(b["from_on"]) === h.on,
      )
    )
      continue;
    await port.create("term_breaks", {
      term_id: term["id"],
      name: h.name,
      kind: "holiday",
      from_on: h.on,
      to_on: h.on,
    });
    added += 1;
  }
  return { added, skipped };
}

export type ChangeKind = "cancelled" | "room" | "substitute";
export interface ChangeInput {
  on: string;
  classId: string;
  kind: ChangeKind;
  room: string;
  staffId: string;
  note: string;
}
/** A one-off change on a day the class meets, within its term. */
export async function addChange(
  port: StaffPort,
  d: TimetableData,
  v: ChangeInput,
  t: T,
): Promise<Row> {
  const cls = byId(d.classes, v.classId);
  if (cls === undefined) throw new Error(t("o3.pickClass"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.on)) throw new Error(t("o2.needDay"));
  const slot = d.slots.find(
    (s) => str(s["class_id"]) === v.classId && s["weekday"] === dayKey(v.on),
  );
  if (slot === undefined)
    throw new Error(t("o2.notADay", { cls: str(cls["name"]) }));
  const term = byId(d.terms, cls["term_id"]);
  if (
    term !== undefined &&
    (v.on < dayOf(term["starts_on"]) || v.on > dayOf(term["ends_on"]))
  )
    throw new Error(t("o2.outsideTerm"));
  if (v.kind === "room" && v.room.trim() === "")
    throw new Error(t("o2.needRoom"));
  if (v.kind === "substitute" && v.staffId === "")
    throw new Error(t("o2.needSub"));
  return port.create("timetable_changes", {
    class_id: cls["id"],
    slot_id: slot["id"],
    on_date: v.on,
    kind: v.kind,
    room: v.kind === "room" ? v.room.trim() : null,
    staff_id: v.kind === "substitute" ? Number(v.staffId) : null,
    note: v.note.trim() === "" ? null : v.note.trim().slice(0, 300),
  });
}

export default function Timetable({
  port,
  preload,
  sheet: startSheet = false,
}: ScreenProps & { preload?: TimetableData; sheet?: boolean }) {
  const { t } = useI18n();
  const id = useId();
  const [d, setD] = useState<TimetableData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [termId, setTermId] = useState<string | null>(null);
  const [adding, setAdding] = useState(startSheet);
  const [editing, setEditing] = useState<Row | null>(null);
  const [paste, setPaste] = useState("");
  const [pasteNote, setPasteNote] = useState<string | null>(null);

  const load = () => {
    setError(null);
    loadTimetable(port)
      .then(setD)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : String(e)),
      );
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("staffnav.timetable");
  if (error !== null)
    return (
      <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>
    );
  if (d === null) return <Page title={title}>{<Loading />}</Page>;

  const me = port.me();
  const zone = port.zone();
  const term =
    (termId === null ? undefined : byId(d.terms, termId)) ??
    currentTerm(d.terms, port.today());
  const sorted = [...d.terms].sort((a, b) =>
    dayOf(a["starts_on"]).localeCompare(dayOf(b["starts_on"])),
  );
  const picker =
    term === null ? undefined : (
      <Picker
        label={t("o8.term")}
        value={str(term["id"])}
        options={sorted.map((x) => ({
          key: str(x["id"]),
          label: `${str(x["school_year"])} · ${str(x["name"])}`,
        }))}
        onPick={setTermId}
      />
    );
  if (term === null)
    return <Page title={title}>{<NoTerms port={port} />}</Page>;

  const classes = d.classes.filter(
    (c) => str(c["term_id"]) === str(term["id"]),
  );
  const dayName = (k: string) => t(`o2.d.${k}` as MessageKey);
  const slotRows = classes.map((c) => {
    const slots = d.slots
      .filter((s) => str(s["class_id"]) === str(c["id"]))
      .sort(
        (a, b) =>
          DAYS.indexOf(a["weekday"] as never) -
          DAYS.indexOf(b["weekday"] as never),
      );
    const times = [
      ...new Set(slots.map((s) => `${str(s["starts"])}–${str(s["ends"])}`)),
    ];
    const room = str(
      slots.find((s) => s["room"] !== null && s["room"] !== undefined)?.[
        "room"
      ] ?? c["room"],
    );
    const link = str(c["meeting_link"]);
    return {
      c,
      when:
        slots.length === 0
          ? null
          : {
              days: slots.map((s) => dayName(str(s["weekday"]))).join(", "),
              times: times.join(", "),
            },
      room,
      link,
    };
  });
  const changes = d.changes
    .filter(
      (x) =>
        classes.some((c) => str(c["id"]) === str(x["class_id"])) &&
        dayOf(x["on_date"]) >= port.today(),
    )
    .sort((a, b) => dayOf(a["on_date"]).localeCompare(dayOf(b["on_date"])));
  const slotRoom = (x: Row) =>
    str(
      byId(d.slots, x["slot_id"])?.["room"] ??
        byId(d.classes, x["class_id"])?.["room"],
    );
  const changeChip = (x: Row) => {
    switch (x["kind"]) {
      case "room":
        return (
          <Chip tone="t-warn" icon="door-open">
            {slotRoom(x) !== ""
              ? t("o2.roomNot", { room: str(x["room"]), was: slotRoom(x) })
              : t("o2.roomOnly", { room: str(x["room"]) })}
          </Chip>
        );
      case "substitute":
        return (
          <Chip tone="t-info" icon="user-round">
            {t("o2.teaches", {
              name: str(byId(d.staff, x["staff_id"])?.["name"]),
            })}
          </Chip>
        );
      case "moved":
        return (
          <Chip tone="t-info">
            {t("o2.moved", { from: str(x["starts"]), to: str(x["ends"]) })}
          </Chip>
        );
      default:
        return <Chip tone="t-danger">{t("o2.cancelled")}</Chip>;
    }
  };

  const slotsCard = (
    <Card title={t("o2.slots")}>
      <Table
        label={t("o2.slots")}
        cols={[t("o3.class"), t("o2.when"), t("o2.where")]}
        rowKey={(i) => str(slotRows[i]!.c["id"])}
        rows={slotRows.map(({ c, when, room, link }) => {
          const name = str(
            byId(d.courses, c["course_id"])?.["title"] ?? c["name"],
          );
          return [
            me.can("classes", "update") ? (
              <button
                type="button"
                className="linklike"
                onClick={() => setEditing(c)}
              >
                {name}
              </button>
            ) : (
              name
            ),
            when === null ? (
              "—"
            ) : (
              <>
                {when.days} · <span className="m">{when.times}</span>
              </>
            ),
            link !== "" ? (
              <>
                {t("o2.online")} ·{" "}
                <span className="m">{link.replace(/^https?:\/\//, "")}</span>
              </>
            ) : (
              room || "—"
            ),
          ];
        })}
      />
      <div className="row">
        <h2 className="h3 grow">{t("o2.changes")}</h2>
        {me.can("timetable_changes", "create") ? (
          <Btn small icon="plus" onClick={() => setAdding(true)}>
            {t("o2.addChange")}
          </Btn>
        ) : null}
      </div>
      {changes.length === 0 ? (
        <p className="tiny">{t("o2.noChanges")}</p>
      ) : (
        <Table
          label={t("o2.changes")}
          cols={[t("o2.day"), t("o3.class"), t("o2.change")]}
          rowKey={(i) => str(changes[i]!["id"])}
          rows={changes.map((x) => [
            <span className="m">{fmtDay(dayOf(x["on_date"]), zone)}</span>,
            str(byId(d.classes, x["class_id"])?.["name"]),
            changeChip(x),
          ])}
        />
      )}
      <p className="tiny">{t("o2.mailed")}</p>
      {port.source === "live" ? <NotYet what={t("o2.mail")} /> : null}
    </Card>
  );

  const { breaks, holidays } = breaksOf(d, term);
  const termCard = (
    <Card
      title={`${str(term["name"])} · ${str(term["school_year"])}`}
      right={<Chip>{t("o2.weeks", { n: weeksOf(term) })}</Chip>}
    >
      <p className="m">
        {fmtDay(dayOf(term["starts_on"]), zone)} –{" "}
        {fmtDay(dayOf(term["ends_on"]), zone)}
      </p>
      <h2 className="h3">{t("o2.breaks")}</h2>
      {breaks.length === 0 ? <p className="tiny">{t("o2.noBreaks")}</p> : null}
      {breaks.map((b) => (
        <p key={str(b["id"])} className="tiny">
          {str(b["name"])}{" "}
          <span className="m">
            {fmtDay(dayOf(b["from_on"]), zone)} – {fmtDay(dayOf(b["to_on"]), zone)}
          </span>
        </p>
      ))}
      <h2 className="h3">{t("o2.holidays")}</h2>
      <p className="m tiny">
        {holidays.length === 0
          ? "—"
          : holidays.map((h) => fmtDay(dayOf(h["from_on"]), zone)).join(" · ")}
      </p>
      {me.can("term_breaks", "create") ? (
        <>
          <Field id={`${id}-h`} label={t("o2.paste")} hint={t("o2.pasteHint")}>
            <textarea
              id={`${id}-h`}
              className="in m"
              style={{ minHeight: 70 }}
              placeholder="2026-10-05 Implantação da República"
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
            />
          </Field>
          <div>
            <Btn
              small
              disabled={paste.trim() === ""}
              onClick={() => {
                setPasteNote(null);
                addHolidays(port, d, term, paste, t)
                  .then(({ added, skipped }) => {
                    say(t("o2.added", { n: added }));
                    setPaste(skipped.join("\n"));
                    if (skipped.length > 0)
                      setPasteNote(t("o2.skipped", { n: skipped.length }));
                    load();
                  })
                  .catch((e: unknown) =>
                    setPasteNote(e instanceof Error ? e.message : String(e)),
                  );
              }}
            >
              {t("o2.addDates")}
            </Btn>
          </div>
          {pasteNote !== null ? (
            <Note tone="t-warn" icon="circle-alert">
              {pasteNote}
            </Note>
          ) : null}
        </>
      ) : null}
    </Card>
  );

  return (
    <Page title={title} {...(picker !== undefined ? { picker } : {})}>
      <div className="s-cols r15">
        {slotsCard}
        {termCard}
      </div>
      {adding ? (
        <ChangeSheet
          port={port}
          d={d}
          classes={classes}
          onClose={() => setAdding(false)}
          onDone={load}
        />
      ) : null}
      {editing !== null ? (
        <WhereDialog
          port={port}
          d={d}
          cls={editing}
          onClose={() => setEditing(null)}
          onDone={load}
        />
      ) : null}
    </Page>
  );
}

function ChangeSheet({
  port,
  d,
  classes,
  onClose,
  onDone,
}: {
  port: StaffPort;
  d: TimetableData;
  classes: Row[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const id = useId();
  const [v, setV] = useState<ChangeInput>({
    on: port.today(),
    classId: str(classes[0]?.["id"]),
    kind: "substitute",
    room: "",
    staffId: "",
    note: "",
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const teachers = d.staff.filter(
    (s) =>
      s["active"] !== false &&
      ["teacher", "assistant", "head", "instructor"].includes(str(s["kind"])) &&
      !d.classStaff.some(
        (cs) =>
          str(cs["class_id"]) === v.classId &&
          str(cs["staff_id"]) === str(s["id"]),
      ),
  );
  return (
    <Sheet
      title={t("o2.changeTitle")}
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
              addChange(port, d, v, t)
                .then(() => {
                  say(t("o2.saved"));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) =>
                  setProblem(e instanceof Error ? e.message : String(e)),
                )
                .finally(() => setBusy(false));
            }}
          >
            {t("o2.saveTell")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-d`} label={t("o2.day")}>
        <input
          id={`${id}-d`}
          className="in m"
          type="date"
          value={v.on}
          onChange={(e) => setV({ ...v, on: e.target.value })}
        />
      </Field>
      <Field id={`${id}-c`} label={t("o3.class")}>
        <select
          id={`${id}-c`}
          className="in"
          value={v.classId}
          onChange={(e) => setV({ ...v, classId: e.target.value, staffId: "" })}
        >
          {classes.map((c) => (
            <option key={str(c["id"])} value={str(c["id"])}>
              {str(
                d.courses.find((x) => str(x["id"]) === str(c["course_id"]))?.[
                  "title"
                ] ?? c["name"],
              )}
            </option>
          ))}
        </select>
      </Field>
      <fieldset
        className="col"
        style={{ border: "none", padding: 0, margin: 0, gap: 8 }}
      >
        <legend className="lbl" style={{ marginBottom: 6 }}>
          {t("o2.change")}
        </legend>
        <Radio
          name={`${id}-k`}
          checked={v.kind === "cancelled"}
          onChange={() => setV({ ...v, kind: "cancelled" })}
          label={t("o2.k.cancelled")}
        />
        <Radio
          name={`${id}-k`}
          checked={v.kind === "room"}
          onChange={() => setV({ ...v, kind: "room" })}
          label={t("o2.k.room")}
        />
        <Radio
          name={`${id}-k`}
          checked={v.kind === "substitute"}
          onChange={() => setV({ ...v, kind: "substitute" })}
          label={t("o2.k.substitute")}
          {...(v.staffId !== ""
            ? { sub: str(byId(d.staff, v.staffId)?.["name"]) }
            : {})}
        />
      </fieldset>
      {v.kind === "room" ? (
        <Field id={`${id}-r`} label={t("o2.room")}>
          <input
            id={`${id}-r`}
            className="in"
            maxLength={40}
            value={v.room}
            onChange={(e) => setV({ ...v, room: e.target.value })}
          />
        </Field>
      ) : null}
      {v.kind === "substitute" ? (
        <Field id={`${id}-s`} label={t("o2.who")}>
          <select
            id={`${id}-s`}
            className="in"
            value={v.staffId}
            onChange={(e) => setV({ ...v, staffId: e.target.value })}
          >
            <option value="">{t("o4.pick")}</option>
            {teachers.map((s) => (
              <option key={str(s["id"])} value={str(s["id"])}>
                {str(s["name"])}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Note icon="mail">{t("o2.mailed")}</Note>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Sheet>
  );
}

/** Where a class meets: its room (each weekly slot's) or its meeting link (a live online class). */
function WhereDialog({
  port,
  d,
  cls,
  onClose,
  onDone,
}: {
  port: StaffPort;
  d: TimetableData;
  cls: Row;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const id = useId();
  const slots = d.slots.filter((s) => str(s["class_id"]) === str(cls["id"]));
  const [room, setRoom] = useState(str(slots[0]?.["room"] ?? cls["room"]));
  const [link, setLink] = useState(str(cls["meeting_link"]));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog
      title={str(cls["name"])}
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
              (async () => {
                if (link.trim() !== "" && !/^https:\/\/\S+$/.test(link.trim()))
                  throw new Error(t("o2.linkHttps"));
                await port.update("classes", cls["id"], {
                  room: room.trim() === "" ? null : room.trim(),
                  meeting_link: link.trim() === "" ? null : link.trim(),
                });
                if (port.me().can("timetable_slots", "update"))
                  for (const s of slots)
                    await port.update("timetable_slots", s["id"], {
                      room: room.trim() === "" ? null : room.trim(),
                    });
              })()
                .then(() => {
                  say(t("o2.whereSaved", { cls: str(cls["name"]) }));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) =>
                  setProblem(e instanceof Error ? e.message : String(e)),
                )
                .finally(() => setBusy(false));
            }}
          >
            {t("staff.save")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-r`} label={t("o2.room")}>
        <input
          id={`${id}-r`}
          className="in"
          maxLength={40}
          value={room}
          onChange={(e) => setRoom(e.target.value)}
        />
      </Field>
      <Field id={`${id}-l`} label={t("o2.link")} hint={t("o2.linkHint")}>
        <input
          id={`${id}-l`}
          className="in m"
          type="url"
          value={link}
          onChange={(e) => setLink(e.target.value)}
        />
      </Field>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}
