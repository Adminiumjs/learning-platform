/**
 * O9 School settings (the owner; comps P4 O9 and O9s, `designs/plan-92/build/p4.mjs:85–98`). The school's details,
 * its ages (D15, D16), its grading (the pass marks O8 counts against), the weekly release and the grace after a due
 * date; what is kept and why (the manifest's record classes); sign-in limits (Q20); the years a purchase is kept
 * (Q25, D56); the shape, and Germany's distance-learning notice. Saved together, with Undo. Map: `workplan/92-t16/4-o9.md`.
 */
import { useEffect, useId, useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/messages.ts";
import { RECORD_CLASSES } from "../../manifest/record-classes.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { Btn, Card, Failed, Field, Loading, Note, NotYet, Table } from "../../staff/parts.tsx";
import { LOOKS, type Look } from "../../data/port.ts";
import { accentReads } from "../../lib/accent.ts";
import type { ModuleId, Row } from "../../staff/port.ts";
import { goStaff, say, useStaff } from "../../staff/state.ts";

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** The columns this screen edits, as the form holds them (text, so a half-typed number is kept as typed). */
export const EDITED = ["school_name", "zone", "minimum_age", "age_of_majority", "sign_up", "academy_pass", "school_pass", "release_day", "grace_days", "keep_signed_in_days", "idle_days", "keep_years", "recordings_keep_days", "affiliates_on", "affiliate_rate", "affiliate_hold_days", "fernusg_notice", "look", "accent", "announcement"] as const;
/** Switches, kept as booleans in the form. */
const BOOLS: readonly Key[] = ["fernusg_notice", "affiliates_on"];
type Key = (typeof EDITED)[number];
export type SettingsForm = Record<Key, string | boolean>;

const NUMBERS: Partial<Record<Key, [number, number]>> = {
  minimum_age: [0, 99],
  age_of_majority: [0, 99],
  academy_pass: [0, 100],
  school_pass: [0, 20],
  grace_days: [0, 60],
  // Q20 (LA13): keep me signed in at most 30 days, at most 7 idle.
  keep_signed_in_days: [1, 30],
  idle_days: [1, 7],
  keep_years: [1, 50],
  // A recording is for revision: at most a year (D28).
  recordings_keep_days: [1, 365],
  // D49: never under the 14-day withdrawal period, so a withdrawn sale never becomes payable.
  affiliate_hold_days: [14, 180],
};

export const formOf = (row: Row): SettingsForm =>
  Object.fromEntries(EDITED.map((k) => [k, BOOLS.includes(k) ? row[k] === true : k === "sign_up" ? (row[k] === "anybody" ? "anybody" : "school") : row[k] === null || row[k] === undefined ? "" : String(row[k])])) as SettingsForm;

/** The form as a patch of what changed; the school's words for the first thing wrong, if any. */
export function patchOf(before: Row, form: SettingsForm, t: T): { patch: Row; problem: string | null } {
  const patch: Row = {};
  for (const k of EDITED) {
    const v = form[k];
    if (BOOLS.includes(k)) {
      if (v !== (before[k] === true)) patch[k] = v;
      continue;
    }
    if (k === "affiliate_rate") {
      const n = Number(String(v).replace(",", "."));
      if (v === "" || !Number.isFinite(n) || n <= 0 || n > 90 || Math.round(n * 100) !== n * 100) return { patch, problem: t("o9.rateRange") };
      if (n !== Number(before[k])) patch[k] = n;
      continue;
    }
    if (k === "sign_up") {
      if (v !== (before[k] === "anybody" ? "anybody" : "school")) patch[k] = v;
      continue;
    }
    const range = NUMBERS[k];
    if (range !== undefined) {
      const n = Number(v);
      if (v === "" || !Number.isInteger(n) || n < range[0] || n > range[1]) return { patch, problem: t("o9.range", { what: t(`o9.f.${k}` as MessageKey), from: range[0], to: range[1] }) };
      if (n !== Number(before[k])) patch[k] = n;
    } else if (k === "accent" || k === "announcement") {
      // An empty field is no accent, no bar: the look's own (stored empty, never "").
      const typed = String(v).trim();
      if (k === "accent" && typed !== "" && !accentReads(typed)) return { patch, problem: t("o9.accentLow") };
      if (typed !== String(before[k] ?? "")) patch[k] = typed === "" ? null : typed;
    } else if (v !== String(before[k] ?? "")) patch[k] = k === "school_name" ? String(v).trim() : v;
  }
  if (String(form.school_name).trim() === "") return { patch, problem: t("setup.needName") };
  if (Number(form.minimum_age) > Number(form.age_of_majority)) return { patch, problem: t("o9.agesOrder") };
  return { patch, problem: null };
}

const H3 = ({ children }: { children: ReactNode }) => <h2 className="h3">{children}</h2>;

/** A number typed inside a sentence (the comp's "Keep purchases for at least [5] years"). */
function Inline({ label, value, onChange, decimal = false }: { label: string; value: string; onChange: (v: string) => void; decimal?: boolean }) {
  return <input className="in m" inputMode={decimal ? "decimal" : "numeric"} aria-label={label} value={value} onChange={(e) => onChange(e.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, ""))} style={{ width: 64, minHeight: 34, display: "inline-block", padding: "4px 8px" }} />;
}

/** The comp's sentence with its holes: `{a}` in the words takes the first part given, `{b}` the second. */
function Sentence({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  const bits = text.split(/(\{\w+\})/g);
  return (
    <span className="row wrap" style={{ gap: 8 }}>
      {bits.map((b, i) => {
        const m = /^\{(\w+)\}$/.exec(b);
        return m !== null ? <span key={i}>{parts[m[1]!]}</span> : b.trim() === "" ? null : <span key={i}>{b.trim()}</span>;
      })}
    </span>
  );
}

export default function Settings({ port, preload }: ScreenProps & { preload?: Row }) {
  const { t } = useI18n();
  const id = useId();
  const school = useStaff((s) => s.school);
  const [row, setRow] = useState<Row | null>(preload ?? null);
  const [form, setForm] = useState<SettingsForm | null>(preload !== undefined ? formOf(preload) : null);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setError(null);
    port
      .rows("settings")
      .then(([r]) => {
        setRow(r ?? {});
        setForm(formOf(r ?? {}));
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  if (error !== null) return <Page title={t("staffnav.schoolSettings")}>{<Failed message={error} onRetry={load} />}</Page>;
  if (row === null || form === null) return <Page title={t("staffnav.schoolSettings")}>{<Loading />}</Page>;

  const set = (k: Key, v: string | boolean) => setForm({ ...form, [k]: v });
  const { patch, problem: wrong } = patchOf(row, form, t);
  const dirty = Object.keys(patch).length > 0;

  const write = async (values: Row, before: Row) => {
    const saved = await port.update("settings", row["id"], values);
    const next = { ...row, ...saved };
    setRow(next);
    setForm(formOf(next));
    return before;
  };
  const save = async () => {
    setProblem(wrong);
    if (wrong !== null || !dirty) return;
    setBusy(true);
    const before = Object.fromEntries(Object.keys(patch).map((k) => [k, row[k]]));
    try {
      await write(patch, before);
      say(t("o9.saved"), () => void write(before, patch).catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e))));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const modules = port.modules();
  const shape = (["creator", "academy", "school"] as ModuleId[]).filter((m) => modules[m]);
  const live = port.source === "live";
  const num = (k: Key, hint?: string) => (
    <Field id={`${id}-${k}`} label={t(`o9.f.${k}` as MessageKey)} {...(hint !== undefined ? { hint } : {})}>
      <input id={`${id}-${k}`} className="in m" inputMode="numeric" value={String(form[k])} aria-describedby={hint !== undefined ? `${id}-${k}-h` : undefined} onChange={(e) => set(k, e.target.value.replace(/\D/g, ""))} />
    </Field>
  );
  const grid = (children: ReactNode) => <div className="s-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>{children}</div>;

  const a = (
    <Card>
      <H3>{t("o9.details")}</H3>
      {grid(
        <>
          <Field id={`${id}-sn`} label={t("o9.f.school_name")}>
            <input id={`${id}-sn`} className="in" maxLength={80} value={String(form.school_name)} onChange={(e) => set("school_name", e.target.value)} />
          </Field>
          <Field id={`${id}-sz`} label={t("o9.f.zone")}>
            <input id={`${id}-sz`} className="in" value={String(form.zone)} onChange={(e) => set("zone", e.target.value)} />
          </Field>
        </>,
      )}
      <p className="tiny">
        {t("setup.currency")}: {port.currency()} ·{" "}
        <a
          href="#set-up"
          onClick={(e) => {
            e.preventDefault();
            goStaff("setup");
          }}
        >
          {t("o9.changeCurrency")}
        </a>
      </p>
      <H3>{t("o9.age")}</H3>
      {grid(
        <>
          {num("minimum_age", t("o9.minimumAgeHint"))}
          {num("age_of_majority", t("o9.majorityHint"))}
          <Field id={`${id}-su`} label={t("o9.f.sign_up")} hint={t(form.sign_up === "anybody" ? "o9.signUp.anybodySub" : "o9.signUp.schoolSub")}>
            <select id={`${id}-su`} className="in" value={String(form.sign_up)} aria-describedby={`${id}-su-h`} onChange={(e) => set("sign_up", e.target.value)}>
              <option value="anybody">{t("o9.signUp.anybody")}</option>
              <option value="school">{t("o9.signUp.school")}</option>
            </select>
          </Field>
        </>,
      )}
      <H3>{t("o9.scales")}</H3>
      <div className="tiny">
        <Sentence
          text={t("o9.scalesLine")}
          parts={{
            a: <Inline label={t("o9.f.academy_pass")} value={String(form.academy_pass)} onChange={(v) => set("academy_pass", v)} />,
            b: <Inline label={t("o9.f.school_pass")} value={String(form.school_pass)} onChange={(v) => set("school_pass", v)} />,
          }}
        />
      </div>
      {grid(
        <>
          <Field id={`${id}-rd`} label={t("o9.f.release_day")}>
            <select id={`${id}-rd`} className="in" value={String(form.release_day)} onChange={(e) => set("release_day", e.target.value)}>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {t(`o9.day.${d}` as MessageKey)}
                </option>
              ))}
            </select>
          </Field>
          <Field id={`${id}-gr`} label={t("o9.f.grace_days")}>
            <span className="row" style={{ gap: 8 }}>
              <input id={`${id}-gr`} className="in m" inputMode="numeric" value={String(form.grace_days)} onChange={(e) => set("grace_days", e.target.value.replace(/\D/g, ""))} />
              <span className="tiny">{t("o9.days")}</span>
            </span>
          </Field>
        </>,
      )}
    </Card>
  );

  const b = (
    <Card>
      <H3>{t("o9.records")}</H3>
      <Table
        label={t("o9.retention")}
        cols={[t("o9.record"), t("o9.kept"), t("o9.why")]}
        rows={[
          ...RECORD_CLASSES.map((c) => [c.label["en-US"] ?? c.key, t(`o9.keep.${c.keep.n === 1 ? c.keep.unit.slice(0, -1) : c.keep.unit}` as MessageKey, { n: c.keep.n }), t("law" in c && c.law === "tax" ? "o9.why.tax" : "o9.why.education")]),
          [t("o9.recordings"), <Sentence text={t("o9.recordingsKept")} parts={{ a: <Inline label={t("o9.f.recordings_keep_days")} value={String(form.recordings_keep_days)} onChange={(v) => set("recordings_keep_days", v)} /> }} />, t("o9.why.revision")],
        ]}
      />
      <H3>{t("o9.affiliates")}</H3>
      <label htmlFor={`${id}-af`} className="row" style={{ gap: 10, cursor: "pointer", alignItems: "flex-start" }}>
        <input id={`${id}-af`} type="checkbox" checked={form.affiliates_on === true} onChange={(e) => set("affiliates_on", e.target.checked)} />
        <span style={{ fontWeight: 600 }}>{t("o9.f.affiliates_on")}</span>
      </label>
      {form.affiliates_on === true ? (
        <div className="tiny">
          <Sentence
            text={t("o9.affiliatesLine")}
            parts={{
              a: <Inline decimal label={t("o9.f.affiliate_rate")} value={String(form.affiliate_rate)} onChange={(v) => set("affiliate_rate", v)} />,
              b: <Inline label={t("o9.f.affiliate_hold_days")} value={String(form.affiliate_hold_days)} onChange={(v) => set("affiliate_hold_days", v)} />,
            }}
          />
        </div>
      ) : null}
      <H3>{t("o9.signIn")}</H3>
      <div className="tiny">
        <Sentence
          text={t("o9.signInLine")}
          parts={{
            a: <Inline label={t("o9.f.keep_signed_in_days")} value={String(form.keep_signed_in_days)} onChange={(v) => set("keep_signed_in_days", v)} />,
            b: <Inline label={t("o9.f.idle_days")} value={String(form.idle_days)} onChange={(v) => set("idle_days", v)} />,
          }}
        />
      </div>
      {live ? <NotYet what={t("o9.signInApplied")} /> : null}
      <H3>{t("o9.players")}</H3>
      {live ? <NotYet what={t("o9.players")} /> : <p className="tiny">{t("o9.playersLine")}</p>}
      <div className="row" style={{ gap: 8 }}>
        <Sentence text={t("o9.keepLine")} parts={{ a: <Inline label={t("o9.f.keep_years")} value={String(form.keep_years)} onChange={(v) => set("keep_years", v)} /> }} />
      </div>
      <p className="tiny">{t("o9.keepQuote", { school: String(form.school_name), n: String(form.keep_years) })}</p>
      <H3>{t("o9.shape")}</H3>
      <p className="tiny">
        {shape.map((m) => t(`setup.shape.${m}` as MessageKey)).join(" · ")} ·{" "}
        <a
          href="#set-up"
          onClick={(e) => {
            e.preventDefault();
            goStaff("setup");
          }}
        >
          {t("o9.changeShape")}
        </a>
      </p>
      {row["country"] === "DE" ? (
        <>
          <Note icon="scale">
            <b>FernUSG.</b> {t("o9.fernusg")}
          </Note>
          <label htmlFor={`${id}-fu`} className="row" style={{ gap: 10, cursor: "pointer", alignItems: "flex-start" }}>
            <input id={`${id}-fu`} type="checkbox" checked={form.fernusg_notice === true} onChange={(e) => set("fernusg_notice", e.target.checked)} />
            <span style={{ fontWeight: 600 }}>{t("o9.f.fernusg_notice")}</span>
          </label>
        </>
      ) : null}
    </Card>
  );

  // P8 F: the Look pane, the last section. A look changes tokens and faces only; the accent is held to AA.
  const swatch = (look: Look) => (
    <button key={look} type="button" className={`look-swatch${form.look === look ? " on" : ""}`} aria-pressed={form.look === look} onClick={() => set("look", look)}>
      <span className="lp look-chips" data-skin={look === "classroom" ? undefined : look} data-theme="light" aria-hidden="true">
        {["bg", "surface", "accent", "fg"].map((tok) => (
          <span key={tok} style={{ background: `var(--${tok})` }} />
        ))}
      </span>
      <b>{t(`o9.look.${look}` as MessageKey)}</b>
      <span className="tiny">{t(`o9.look.${look}.sub` as MessageKey)}</span>
    </button>
  );
  const typedAccent = String(form.accent).trim();
  const look = (
    <Card>
      <H3>{t("o9.look")}</H3>
      <div role="group" aria-label={t("o9.look")} className="s-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        {LOOKS.map(swatch)}
      </div>
      <p className="tiny">{t("o9.lookLine")}</p>
      <H3>{t("o9.brand")}</H3>
      {grid(
        <>
          <Field id={`${id}-ac`} label={t("o9.f.accent")} hint={t("o9.accentHint")}>
            <input id={`${id}-ac`} className="in m" placeholder="#0f766e" aria-describedby={`${id}-ac-h`} value={String(form.accent)} onChange={(e) => set("accent", e.target.value)} />
          </Field>
          <Field id={`${id}-an`} label={t("o9.f.announcement")} hint={t("o9.announcementHint")}>
            <input id={`${id}-an`} className="in" maxLength={140} aria-describedby={`${id}-an-h`} value={String(form.announcement)} onChange={(e) => set("announcement", e.target.value)} />
          </Field>
        </>,
      )}
      {typedAccent !== "" && !accentReads(typedAccent) ? (
        <Note tone="t-warn" icon="triangle-alert">
          {t("o9.accentLow")}
        </Note>
      ) : null}
    </Card>
  );

  return (
    <Page
      title={t("staffnav.schoolSettings")}
      {...(school !== "" ? { picker: <Picker label={t("setup.schoolPicker")} value="school" options={[{ key: "school", label: school }]} onPick={() => undefined} /> } : {})}
      actions={
        <Btn kind="primary" disabled={busy || !dirty} aria-busy={busy} onClick={() => void save()}>
          {t("o9.save")}
        </Btn>
      }
    >
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
      <div className="s-cols even">
        {a}
        {b}
      </div>
      {look}
    </Page>
  );
}
