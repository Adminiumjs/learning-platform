/**
 * O11 Set up your school (the owner, first run; comps P7 O11, O11s, O11r; `designs/plan-92/build/p7.mjs:40–62`).
 * Five steps, each saved as it is left: which kinds of school (the app's parts, D2), the school's details (its
 * settings row), the first course and how students get in, payments (Adminium's Studio, or none, D4), done (add the
 * sample, open Today). Map: `workplan/92-t16/3-o11.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/messages.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { Btn, Card, Field, Icon, Loading, Note, Table } from "../../staff/parts.tsx";
import type { ModuleId, Row, StaffPort } from "../../staff/port.ts";
import { goStaff, say, useStaff } from "../../staff/state.ts";

const STEPS: MessageKey[] = ["setup.step1", "setup.step2", "setup.step3", "setup.step4", "setup.step5"];
const PARTS: ModuleId[] = ["creator", "academy", "school"];
const KINDS = ["recorded", "live_online", "in_person", "mixed"] as const;
const WAYS = ["free", "paid", "given"] as const;
type Way = (typeof WAYS)[number];

/** D15: a school's minimum age defaults to 16 in the EU, 13 in the US and the UK. */
const EU = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));
export const ageDefault = (country: string): number | null => (EU.has(country) ? 16 : country === "US" || country === "GB" ? 13 : null);

const CURRENCIES = ["EUR", "GBP", "USD", "CHF", "SEK", "DKK", "NOK", "PLN", "CZK", "HUF", "RON", "CAD", "AUD"];
const zones = (): string[] => {
  const f = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
  return f === undefined ? [] : f("timeZone");
};

export interface SchoolForm {
  name: string;
  country: string;
  zone: string;
  currency: string;
  minimumAge: string;
  ageOfMajority: string;
  /** Who can make an account on the school's pages. */
  signUp: "anybody" | "school";
}

const str = (v: unknown, d = "") => (typeof v === "string" ? v : typeof v === "number" ? String(v) : d);

function Stepper({ n }: { n: number }) {
  const { t } = useI18n();
  return (
    <ol className="row wrap" style={{ listStyle: "none", padding: 0, margin: 0, gap: 8 }} aria-label={t("setup.steps")}>
      {STEPS.map((s, i) => (
        <li key={s} className={`chip ${i + 1 === n ? "t-acc" : i + 1 < n ? "t-pos" : "t-n"}`} aria-current={i + 1 === n ? "step" : undefined}>
          {i + 1 < n ? <Icon name="check" size={13} /> : <span className="m">{i + 1}</span>}
          {t(s)}
        </li>
      ))}
    </ol>
  );
}

function Choice({
  type,
  name,
  id,
  checked,
  onChange,
  label,
  sub,
}: {
  type: "checkbox" | "radio";
  name?: string;
  id: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  label: string;
  sub?: string;
}) {
  return (
    <label htmlFor={id} style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
      <input type={type} id={id} name={name} className="vh" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={`${type === "checkbox" ? "box" : "radio"} ${checked ? "on" : ""}`} aria-hidden="true">
        {type === "checkbox" && checked ? <Icon name="check" size={14} /> : null}
      </span>
      <span>
        <span style={{ fontWeight: 600 }}>{label}</span>
        {sub ? (
          <span className="tiny" style={{ display: "block" }}>
            {sub}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export interface StepInput {
  parts: Record<ModuleId, boolean>;
  form: SchoolForm;
  course: { title: string; kind: (typeof KINDS)[number]; way: Way };
  settings: Row | null;
  /** The first course's title, once there is one. */
  made: string | null;
}

/** States in which the payment service may still take money: a sign-up whose pay page is open, and a payment made late, too. */
const PAYING = ["pending", "trial", "active", "past_due", "lapsed", "paused", "ending"];
/** A currency as Adminium reads what somebody typed: " gbp" is GBP. What is no code can always be replaced. */
const codeOf = (v: unknown): string | null => /^[A-Z]{3}$/.exec(String(v ?? "").trim().toUpperCase())?.[0] ?? null;
/**
 * Whether the school's currency has to stay. A membership, and a course paid in parts, is paid in the currency it was sold
 * in, and Adminium writes that down only while the settings name the same one.
 */
export const currencyStays = async (port: StaffPort, settings: Row | null): Promise<boolean> => codeOf(settings?.["currency"]) !== null && port.any("memberships", "status", PAYING);
export class CurrencyStays extends Error {}

/** Saves the step being left; throws the school's words when it can't be left yet. */
export async function saveStep(port: StaffPort, step: number, input: StepInput, t: T): Promise<{ made?: string }> {
  const { parts, form, course, made } = input;
  if (step === 1) {
    if (!PARTS.some((p) => parts[p])) throw new Error(t("setup.pickOne"));
    const now = port.modules();
    for (const p of PARTS) if (now[p] !== parts[p]) await port.setPart(p, parts[p]);
  } else if (step === 2) {
    if (form.name.trim() === "") throw new Error(t("setup.needName"));
    const patch = {
      school_name: form.name.trim(),
      country: form.country === "" ? null : form.country,
      zone: form.zone,
      currency: form.currency,
      minimum_age: Number(form.minimumAge),
      age_of_majority: Number(form.ageOfMajority),
      sign_up: form.signUp,
    };
    // Asked right before it is written, of the row as it is now: somebody may have signed up since the page was opened.
    const [now] = await port.rows("settings");
    if (now !== undefined && codeOf(form.currency) !== codeOf(now["currency"]) && (await currencyStays(port, now))) throw new CurrencyStays(t("setup.currencyStays", { currency: codeOf(now["currency"])! }));
    // The hour has no default of its own, and a school's first settings are refused without one.
    if (now === undefined) await port.create("settings", { release_time: "07:00", ...patch });
    else await port.update("settings", now["id"], patch);
  } else if (step === 3 && made === null) {
    const title = course.title.trim();
    if (title === "") throw new Error(t("setup.needTitle"));
    const row = await port.create("courses", { title, kind: course.kind, free_signup: course.way === "free" });
    // A paid course gets its first offer as a draft: its price is set on the course before it goes on sale.
    if (course.way === "paid") await port.create("offers", { title, course_id: row["id"], kind: course.kind, price: 0, state: "draft" });
    return { made: title };
  }
  return {};
}

/** The settings row and the courses, read once (given to the gallery's boards and the render tests up front). */
export interface SetUpData {
  settings: Row;
  courses: Row[];
  stays?: boolean;
}

const formOf = (row: Row, school: string, port: StaffPort): SchoolForm => ({
  name: str(row["school_name"], school),
  country: str(row["country"]),
  zone: str(row["zone"], port.zone()),
  currency: str(row["currency"], port.currency()),
  minimumAge: str(row["minimum_age"], "16"),
  ageOfMajority: str(row["age_of_majority"], "18"),
  // A new school starts open. One that was there before is as it was until somebody chooses here or in School settings.
  signUp: row["id"] === undefined || row["sign_up"] === "anybody" ? "anybody" : "school",
});

export default function SetUp({ port, start = 1, preload }: ScreenProps & { start?: number; preload?: SetUpData }) {
  const { t } = useI18n();
  const id = useId();
  const school = useStaff((s) => s.school);
  const [step, setStep] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Row | null>(preload?.settings ?? null);
  const [courses, setCourses] = useState<Row[] | null>(preload?.courses ?? null);
  const [parts, setParts] = useState<Record<ModuleId, boolean>>(port.modules());
  const [form, setForm] = useState<SchoolForm>(formOf(preload?.settings ?? {}, school, port));
  const [course, setCourse] = useState({ title: "", kind: "recorded" as (typeof KINDS)[number], way: "paid" as Way });
  const [pay, setPay] = useState<"studio" | "none">("studio");
  const [made, setMade] = useState<string | null>(preload !== undefined && preload.courses.length > 0 ? str(preload.courses[0]!["title"]) : null);

  const [stays, setStays] = useState(preload?.stays ?? false);

  const load = () => {
    setError(null);
    Promise.all([port.rows("settings").then(async ([row = {}]) => ({ row, bound: await currencyStays(port, row) })), port.rows("courses")])
      .then(([{ row, bound }, c]) => {
        setStays(bound);
        setSettings(row);
        setCourses(c);
        setForm(formOf(row, school, port));
        if (c.length > 0) setMade(str(c[0]!["title"]));
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const save = async (): Promise<boolean> => {
    setError(null);
    setBusy(true);
    try {
      const out = await saveStep(port, step, { parts, form, course, settings, made }, t);
      if (out.made !== undefined) setMade(out.made);
      return true;
    } catch (e) {
      // Somebody signed up meanwhile: the field shows the currency that stays.
      if (e instanceof CurrencyStays) load();
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const next = async () => {
    if (!(await save())) return;
    // "Connect Stripe or PayPal in Studio" opens Studio › Payments in a new tab, while payments are still off.
    if (step === 4 && pay === "studio" && !port.payments().on) window.open("/studio/payments", "_blank", "noopener");
    setStep(step + 1);
  };

  const addSample = async () => {
    setBusy(true);
    setError(null);
    try {
      await port.addSample();
      say(t("setup.sampleAdded"));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const age = ageDefault(form.country);
  const countryName = (c: string) => {
    try {
      return new Intl.DisplayNames(["en"], { type: "region" }).of(c) ?? c;
    } catch {
      return c;
    }
  };
  const chosen = PARTS.filter((p) => parts[p]);

  const body = (() => {
    switch (step) {
      case 1:
        return (
          <>
            <h2 className="h2">{t("setup.kindsTitle")}</h2>
            <p className="sub">{t("setup.kindsSub")}</p>
            {PARTS.map((p) => (
              <Choice
                key={p}
                type="checkbox"
                id={`${id}-sh-${p}`}
                checked={parts[p]}
                onChange={(on) => setParts({ ...parts, [p]: on })}
                label={t(`setup.shape.${p}` as MessageKey)}
                sub={t(`setup.shape.${p}Sub` as MessageKey)}
              />
            ))}
          </>
        );
      case 2:
        return (
          <>
            <h2 className="h2">{t("setup.schoolTitle")}</h2>
            <div className="s-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
              <Field id={`${id}-n`} label={t("setup.name")}>
                <input id={`${id}-n`} className="in" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field id={`${id}-c`} label={t("setup.country")}>
                <input
                  id={`${id}-c`}
                  className="in m"
                  maxLength={2}
                  value={form.country}
                  placeholder="PT"
                  onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") })}
                />
              </Field>
              <Field id={`${id}-z`} label={t("setup.zone")}>
                <>
                  <input id={`${id}-z`} className="in" list={`${id}-zones`} value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} />
                  <datalist id={`${id}-zones`}>
                    {zones().map((z) => (
                      <option key={z} value={z} />
                    ))}
                  </datalist>
                </>
              </Field>
              <Field id={`${id}-cu`} label={t("setup.currency")} {...(stays ? { hint: t("setup.currencyStays", { currency: form.currency }) } : {})}>
                <select id={`${id}-cu`} className="in" value={form.currency} disabled={stays} aria-describedby={stays ? `${id}-cu-h` : undefined} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                  {[...new Set([form.currency, ...CURRENCIES])].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field id={`${id}-a`} label={t("setup.minimumAge")} {...(age !== null ? { hint: t("setup.ageDefault", { country: countryName(form.country), age }) } : {})}>
                <input
                  id={`${id}-a`}
                  className="in m"
                  inputMode="numeric"
                  value={form.minimumAge}
                  aria-describedby={age !== null ? `${id}-a-h` : undefined}
                  onChange={(e) => setForm({ ...form, minimumAge: e.target.value.replace(/\D/g, "") })}
                />
              </Field>
              <Field id={`${id}-m`} label={t("setup.ageOfMajority")}>
                <input id={`${id}-m`} className="in m" inputMode="numeric" value={form.ageOfMajority} onChange={(e) => setForm({ ...form, ageOfMajority: e.target.value.replace(/\D/g, "") })} />
              </Field>
            </div>
            <fieldset className="col" style={{ border: "none", padding: 0, margin: 0, gap: 8 }}>
              <legend className="lbl" style={{ marginBottom: 6 }}>
                {t("o9.f.sign_up")}
              </legend>
              {(["anybody", "school"] as const).map((who) => (
                <Choice key={who} type="radio" name={`${id}-su`} id={`${id}-su-${who}`} checked={form.signUp === who} onChange={() => setForm({ ...form, signUp: who })} label={t(`o9.signUp.${who}`)} sub={t(`o9.signUp.${who}Sub`)} />
              ))}
            </fieldset>
            {settings?.["id"] !== undefined && settings["sign_up"] !== "anybody" ? <Note>{t("setup.signUpOffer")}</Note> : null}
          </>
        );
      case 3:
        return (
          <>
            <h2 className="h2">{t("setup.courseTitle")}</h2>
            {made !== null ? (
              <Note tone="t-pos" icon="circle-check">
                {t("setup.courseMade", { title: made })}
              </Note>
            ) : (
              <>
                <Field id={`${id}-ct`} label={t("setup.title2")}>
                  <input id={`${id}-ct`} className="in" value={course.title} onChange={(e) => setCourse({ ...course, title: e.target.value })} />
                </Field>
                <Field id={`${id}-ck`} label={t("setup.kind")}>
                  <select id={`${id}-ck`} className="in" value={course.kind} onChange={(e) => setCourse({ ...course, kind: e.target.value as (typeof KINDS)[number] })}>
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t(`setup.kind.${k}` as MessageKey)}
                      </option>
                    ))}
                  </select>
                </Field>
                <fieldset className="col" style={{ border: "none", padding: 0, margin: 0, gap: 8 }}>
                  <legend className="lbl" style={{ marginBottom: 6 }}>
                    {t("setup.way")}
                  </legend>
                  {WAYS.map((w) => (
                    <Choice
                      key={w}
                      type="radio"
                      name={`${id}-ci`}
                      id={`${id}-ci-${w}`}
                      checked={course.way === w}
                      onChange={() => setCourse({ ...course, way: w })}
                      label={t(`setup.way.${w}` as MessageKey)}
                      {...(w === "given" ? { sub: t("setup.way.givenSub") } : {})}
                    />
                  ))}
                </fieldset>
              </>
            )}
          </>
        );
      case 4:
        return (
          <>
            <h2 className="h2">{t("setup.paymentsTitle")}</h2>
            <Choice type="radio" name={`${id}-pm`} id={`${id}-pm-s`} checked={pay === "studio"} onChange={() => setPay("studio")} label={t("setup.pay.studio")} sub={t("setup.pay.studioSub")} />
            <Choice type="radio" name={`${id}-pm`} id={`${id}-pm-n`} checked={pay === "none"} onChange={() => setPay("none")} label={t("setup.pay.none")} sub={t("setup.pay.noneSub")} />
            {pay === "studio" && port.payments().on ? (
              <Note tone="t-pos" icon="circle-check">
                {t(port.payments().online ? "setup.pay.online" : "setup.pay.onNotOnline")}
              </Note>
            ) : null}
          </>
        );
      default:
        return (
          <>
            <h2 className="h2">{t("setup.doneTitle")}</h2>
            <p className="sub">{made !== null ? t("setup.doneNext", { title: made }) : t("setup.doneNextNoCourse")}</p>
            {chosen.length > 1 ? (
              <Table
                label={t("setup.shapesLabel")}
                cols={[t("setup.shape"), t("setup.turnsOn")]}
                rows={chosen.map((p) => [t(`setup.shape.${p}` as MessageKey), t(`setup.turns.${p}` as MessageKey)])}
              />
            ) : null}
            <div className="row wrap">
              <Btn icon="database" disabled={busy} onClick={() => void addSample()}>
                {t("setup.addSample")}
              </Btn>
              <Btn kind="primary" onClick={() => goStaff("today")}>
                {t("setup.openToday")}
              </Btn>
            </div>
          </>
        );
    }
  })();

  return (
    <Page title={t("setup.title")} picker={school !== "" ? <Picker label={t("setup.schoolPicker")} value="school" options={[{ key: "school", label: school }]} onPick={() => undefined} /> : undefined}>
      <div style={{ maxWidth: 760, display: "flex", flexDirection: "column", gap: 16 }}>
        <Stepper n={step} />
        {settings === null && courses === null && error === null ? <Loading /> : <Card>{body}</Card>}
        {error !== null ? (
          <Note tone="t-danger" icon="circle-alert">
            {error}
          </Note>
        ) : null}
        <div className="row">
          {step > 1 ? (
            <Btn kind="quiet" disabled={busy} onClick={() => setStep(step - 1)}>
              {t("setup.back")}
            </Btn>
          ) : null}
          <span className="grow" />
          {step < 5 ? (
            <Btn kind="primary" disabled={busy} aria-busy={busy} onClick={() => void next()}>
              {t("setup.next")}
            </Btn>
          ) : null}
        </div>
      </div>
    </Page>
  );
}
