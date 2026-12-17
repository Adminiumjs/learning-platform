/**
 * O10 Memberships (finance, the head, the owner; comp P5 O10, `designs/plan-92/build/p5.mjs:97–103`). Members by
 * status and what they paid through; failures; plans and collections with their members; a member's periods and
 * Adminium's member desk (plan 90: pause, resume, cancel at the end, cancel now, move to a new price); a plan's price
 * moved. The sample's members are the comps' (LA28). Map: `workplan/92-t16/8-o10.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/messages.ts";
import { MEMBER_STATUSES, PERIOD_STATES } from "../../manifest/tables/memberships.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { fmtDay, fmtMoney } from "../../staff/format.ts";
import { Btn, Card, Chip, Dialog, Failed, Field, Loading, Mono, Note, Sheet, Table } from "../../staff/parts.tsx";
import type { MemberAction, MemberPanel, Row, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";

export interface MembershipsData {
  plans: Row[];
  planCourses: Row[];
  members: Row[];
  periods: Row[];
  unlocks: Row[];
  courses: Row[];
  people: Row[];
}

export async function loadMemberships(port: StaffPort): Promise<MembershipsData> {
  const [plans, planCourses, courses, people] = await Promise.all(["membership_plans", "plan_courses", "courses", "people"].map((r) => port.rows(r)));
  const sample = port.extra?.members;
  const [members, periods, unlocks] =
    sample !== undefined ? [sample.memberships, sample.periods, sample.unlocks] : await Promise.all(["memberships", "membership_periods", "course_unlocks"].map((r) => port.rows(r)));
  return { plans: plans!, planCourses: planCourses!, courses: courses!, people: people!, members: members!, periods: periods!, unlocks: unlocks! };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const byId = (rows: Row[], id: unknown) => rows.find((r) => str(r["id"]) === str(id));

export const memberName = (d: MembershipsData, m: Row) => str(m["name"] ?? byId(d.people, m["person_id"])?.["name"] ?? m["email"]);
/** Members a failed payment left behind: past due, or lapsed. */
export const failures = (d: MembershipsData) => d.members.filter((m) => m["status"] === "lapsed" || m["status"] === "past_due");
/** The courses a member's plan had opened, closed when it lapsed: their credit unlocks, or the plan's collection. */
export function closedCourses(d: MembershipsData, m: Row): string[] {
  const plan = byId(d.plans, m["plan_id"]);
  const ids =
    plan?.["covers"] === "credits"
      ? d.unlocks.filter((u) => str(u["membership_id"]) === str(m["id"])).map((u) => u["course_id"])
      : d.planCourses.filter((pc) => str(pc["plan_id"]) === str(m["plan_id"])).map((pc) => pc["course_id"]);
  return ids.map((id) => str(byId(d.courses, id)?.["title"])).filter((x) => x !== "");
}
export const currentCount = (d: MembershipsData, planId: unknown) =>
  d.members.filter((m) => str(m["plan_id"]) === str(planId) && (m["status"] === "active" || m["status"] === "trial" || m["status"] === "ending")).length;

/** A plan's new price (finance): the plan row, then each paying member is moved by Adminium's desk (30 days' notice). */
export async function movePrice(port: StaffPort, d: MembershipsData, plan: Row, price: string, t: T): Promise<{ moved: number; left: number }> {
  const n = Number(price);
  if (!(n >= 1)) throw new Error(t("o10.priceMin"));
  if (n === Number(plan["price"])) throw new Error(t("o10.priceSame"));
  await port.update("membership_plans", plan["id"], { price: n });
  let moved = 0;
  let left = 0;
  for (const m of d.members.filter((x) => str(x["plan_id"]) === str(plan["id"]) && ["active", "past_due", "ending", "paused"].includes(str(x["status"])))) {
    const panel = await port.memberPanel(m["id"]).catch(() => null);
    if (panel === null || !panel.actions.includes("move-price")) {
      left += 1;
      continue;
    }
    await port.memberAction(panel.membership.id, { action: "move-price" });
    moved += 1;
  }
  return { moved, left };
}

/** A plan from the screen's form: its row, then the courses of a collection (added and taken off). */
export interface PlanInput {
  name: string;
  price: string;
  covers: "all" | "collection" | "credits";
  credits: string;
  description: string;
  courses: string[];
}
export async function savePlan(port: StaffPort, d: MembershipsData, plan: Row | null, v: PlanInput, t: T): Promise<Row> {
  if (v.name.trim() === "") throw new Error(t("o10.needName"));
  if (!(Number(v.price) >= 1)) throw new Error(t("o10.priceMin"));
  const credits = Number(v.credits);
  if (v.covers === "credits" && !(Number.isInteger(credits) && credits >= 1 && credits <= 50)) throw new Error(t("o10.creditsRange"));
  if (v.covers === "collection" && v.courses.length === 0) throw new Error(t("o10.needCourses"));
  const values: Row = {
    name: v.name.trim(),
    price: Number(v.price),
    covers: v.covers,
    credits: v.covers === "credits" ? credits : null,
    description: v.description.trim() === "" ? null : v.description.trim(),
  };
  const row = plan === null ? await port.create("membership_plans", { ...values, period: "month", period_count: 1, active: true }) : await port.update("membership_plans", plan["id"], values);
  const had = d.planCourses.filter((pc) => str(pc["plan_id"]) === str(row["id"]));
  const want = v.covers === "collection" ? v.courses : [];
  for (const c of want) if (!had.some((pc) => str(pc["course_id"]) === c)) await port.create("plan_courses", { plan_id: row["id"], course_id: Number(c) });
  for (const pc of had) if (!want.includes(str(pc["course_id"]))) await port.remove("plan_courses", pc["id"]);
  return row;
}

export default function Memberships({ port, preload, open: startOpen = null }: ScreenProps & { preload?: MembershipsData; open?: { member?: string; dialog?: "price" | "plan" } | null }) {
  const { t } = useI18n();
  const [d, setD] = useState<MembershipsData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [planFilter, setPlanFilter] = useState("all");
  const [member, setMember] = useState<string | null>(startOpen?.member ?? null);
  const [dialog, setDialog] = useState<"price" | "plan" | null>(startOpen?.dialog ?? null);
  const [editing, setEditing] = useState<Row | null>(null);

  const load = () => {
    setError(null);
    loadMemberships(port)
      .then(setD)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("staffnav.memberships");
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;

  const me = port.me();
  const zone = port.zone();
  const money = (n: unknown) => <Mono>{fmtMoney(Number(n), port.currency())}</Mono>;
  const plans = [...d.plans].sort((a, b) => Number(a["sort"] ?? 0) - Number(b["sort"] ?? 0) || Number(a["id"]) - Number(b["id"]));
  const shown = d.members.filter((m) => planFilter === "all" || str(m["plan_id"]) === planFilter);
  const statusChip = (m: Row) => {
    const s = str(m["status"]);
    if (s === "active") return <Chip tone="t-pos">{t("o10.current")}</Chip>;
    if (s === "lapsed")
      return (
        <Chip tone="t-warn">
          {t("o10.lapsed")} {fmtDay(str(m["paid_through"]), zone)}
        </Chip>
      );
    return <Chip tone={s === "past_due" ? "t-warn" : "t-n"}>{(MEMBER_STATUSES as Record<string, string>)[s] ?? s}</Chip>;
  };

  const failed = failures(d);
  const membersCard = (
    <Card title={t("o10.members")}>
      {shown.length === 0 ? (
        <p className="tiny">{t("o10.noMembers")}</p>
      ) : (
        <Table
          label={t("o10.members")}
          cols={[t("o10.member"), t("o10.plan"), t("o10.status"), t("o10.paidThrough")]}
          rowKey={(i) => str(shown[i]!["id"])}
          rows={shown.map((m) => [
            <button type="button" className="linklike" onClick={() => setMember(str(m["id"]))}>
              <b>{memberName(d, m)}</b>
            </button>,
            str(byId(d.plans, m["plan_id"])?.["name"]),
            statusChip(m),
            m["paid_through"] === null || m["paid_through"] === undefined ? "—" : <span className="m">{fmtDay(str(m["paid_through"]), zone)}</span>,
          ])}
        />
      )}
      <h2 className="h3">{t("o10.failures")}</h2>
      {failed.length === 0 ? <p className="tiny">{t("o10.noFailures")}</p> : null}
      {failed.map((m) => {
        const closed = closedCourses(d, m);
        return (
          <p key={str(m["id"])} className="tiny">
            {memberName(d, m)} · {t("o10.failedOn")} <span className="m">{fmtDay(str(m["failed_on"] ?? m["paid_through"]), zone)}</span> ·{" "}
            {t(m["status"] === "lapsed" ? "o10.lapsedLow" : "o10.pastDueLow")}
            {m["status"] === "lapsed" && closed.length > 0 ? `; ${t("o10.closedKept", { courses: closed.join(", ") })}` : ""}
          </p>
        );
      })}
    </Card>
  );

  const plansCard = (
    <Card
      title={t("o10.plans")}
      right={
        me.can("membership_plans", "create") ? (
          <Btn
            kind="quiet"
            small
            icon="plus"
            onClick={() => {
              setEditing(null);
              setDialog("plan");
            }}
          >
            {t("o10.newPlan")}
          </Btn>
        ) : undefined
      }
    >
      <Table
        label={t("o10.plans")}
        cols={[t("o10.plan"), t("o10.price"), t("o10.gives"), t("o10.membersCol")]}
        rowKey={(i) => str(plans[i]!["id"])}
        rows={plans.map((p) => [
          me.can("membership_plans", "update") ? (
            <button
              type="button"
              className="linklike"
              onClick={() => {
                setEditing(p);
                setDialog("plan");
              }}
            >
              <b>{str(p["name"])}</b>
            </button>
          ) : (
            <b>{str(p["name"])}</b>
          ),
          money(p["price"]),
          p["covers"] === "credits" ? (
            <>
              <span className="m">{Number(p["credits"])}</span> {t("o10.creditsMonth")}
            </>
          ) : (
            str(p["description"])
          ),
          <span className="m">{currentCount(d, p["id"])}</span>,
        ])}
      />
      {me.can("membership_plans", "update") ? (
        <Btn small onClick={() => setDialog("price")}>
          {t("o10.movePrice")}
        </Btn>
      ) : null}
    </Card>
  );

  const open = member === null ? undefined : byId(d.members, member);
  return (
    <Page
      title={title}
      picker={
        <Picker
          label={t("o10.plan")}
          value={planFilter}
          options={[{ key: "all", label: t("o10.allPlans") }, ...plans.map((p) => ({ key: str(p["id"]), label: str(p["name"]) }))]}
          onPick={setPlanFilter}
        />
      }
    >
      <div className="s-cols r13">
        {membersCard}
        {plansCard}
      </div>
      {open !== undefined ? <MemberSheet port={port} d={d} m={open} onClose={() => setMember(null)} onSaved={load} /> : null}
      {dialog === "price" ? <PriceDialog port={port} d={d} plans={plans} onClose={() => setDialog(null)} onDone={load} /> : null}
      {dialog === "plan" ? <PlanDialog port={port} d={d} plan={editing} onClose={() => setDialog(null)} onDone={load} /> : null}
    </Page>
  );
}

const SIMPLE: MemberAction[] = ["pause", "resume", "cancel", "undo-cancel", "move-price"];

function MemberSheet({ port, d, m, onClose, onSaved }: { port: StaffPort; d: MembershipsData; m: Row; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const zone = port.zone();
  const [panel, setPanel] = useState<MemberPanel | null | undefined>(undefined);
  const [note, setNote] = useState(str(m["staff_note"]));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    port
      .memberPanel(m["id"])
      .then(setPanel)
      .catch(() => setPanel(null));
  }, [port, m]);
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await f();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const periods = d.periods.filter((p) => str(p["membership_id"]) === str(m["id"])).sort((a, b) => str(b["starts_on"]).localeCompare(str(a["starts_on"])));
  const name = memberName(d, m);
  return (
    <Sheet title={name} onClose={onClose} width={520}>
      <p className="sub">
        {str(byId(d.plans, m["plan_id"])?.["name"])} · {(MEMBER_STATUSES as Record<string, string>)[str(m["status"])] ?? str(m["status"])}
        {m["paid_through"] !== null && m["paid_through"] !== undefined ? (
          <>
            {" "}
            · {t("o10.paidThrough")} <span className="m">{fmtDay(str(m["paid_through"]), zone)}</span>
          </>
        ) : null}
      </p>
      <h3 className="h3">{t("o10.periods")}</h3>
      {periods.length === 0 ? (
        <p className="tiny">{t("o10.noPeriods")}</p>
      ) : (
        <Table
          label={t("o10.periods")}
          cols={[t("o10.from"), t("o10.to"), t("o10.amount"), t("o10.state")]}
          rows={periods.map((p) => [
            <span className="m">{fmtDay(str(p["starts_on"]), zone)}</span>,
            <span className="m">{fmtDay(str(p["ends_on"]), zone)}</span>,
            <Mono>{fmtMoney(Number(p["amount"]), port.currency())}</Mono>,
            (PERIOD_STATES as Record<string, string>)[str(p["state"])] ?? str(p["state"]),
          ])}
        />
      )}
      <h3 className="h3">{t("o10.desk")}</h3>
      {panel === undefined ? <Loading /> : null}
      {panel === null ? <Note>{t(port.source === "live" ? "o10.noRecord" : "o10.deskSample")}</Note> : null}
      {panel !== null && panel !== undefined ? (
        <>
          {panel.membership.needsLookReason !== null ? (
            <Note tone="t-warn" icon="circle-alert">
              {panel.membership.needsLookReason}
            </Note>
          ) : null}
          <div className="row wrap">
            {panel.actions
              .filter((a) => SIMPLE.includes(a))
              .map((a) => (
                <Btn
                  key={a}
                  small
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await port.memberAction(panel.membership.id, { action: a as "pause" });
                      say(t(`o10.did.${a}` as MessageKey, { name }));
                      onSaved();
                      onClose();
                    })
                  }
                >
                  {t(`o10.act.${a}` as MessageKey)}
                </Btn>
              ))}
            {panel.actions.includes("cancel-now") ? (
              <Btn
                small
                kind="danger"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await port.memberAction(panel.membership.id, { action: "cancel-now", refund: panel.unused?.amount ?? null });
                    say(t("o10.did.cancel-now", { name }));
                    onSaved();
                    onClose();
                  })
                }
              >
                {panel.unused !== null ? t("o10.act.cancelNowRefund", { amount: fmtMoney(Number(panel.unused.amount), port.currency()) }) : t("o10.act.cancel-now")}
              </Btn>
            ) : null}
          </div>
          {panel.actions.some((a) => !SIMPLE.includes(a) && a !== "cancel-now") ? <p className="tiny">{t("o10.moreInAdminium")}</p> : null}
        </>
      ) : null}
      {port.source === "live" && port.me().can("memberships", "update") ? (
        <>
          <Field id={`${id}-n`} label={t("o10.note")} hint={t("o10.noteHint")}>
            <textarea id={`${id}-n`} className="in" style={{ minHeight: 70 }} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Btn
            small
            disabled={busy || note === str(m["staff_note"])}
            onClick={() =>
              void run(async () => {
                await port.update("memberships", m["id"], { staff_note: note.trim() === "" ? null : note.trim() });
                say(t("o10.noteSaved"));
                onSaved();
              })
            }
          >
            {t("o10.saveNote")}
          </Btn>
        </>
      ) : null}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Sheet>
  );
}

function PriceDialog({ port, d, plans, onClose, onDone }: { port: StaffPort; d: MembershipsData; plans: Row[]; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [planId, setPlanId] = useState(str(plans[0]?.["id"]));
  const plan = byId(plans, planId);
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const paying = d.members.filter((m) => str(m["plan_id"]) === planId && ["active", "past_due", "ending", "paused"].includes(str(m["status"]))).length;
  return (
    <Dialog
      title={t("o10.movePriceTitle")}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("o3.cancel")}
          </Btn>
          <Btn
            kind="primary"
            disabled={busy || plan === undefined}
            onClick={() => {
              setBusy(true);
              setProblem(null);
              movePrice(port, d, plan!, price, t)
                .then(({ moved, left }) => {
                  say(left === 0 ? t("o10.moved", { n: moved, plan: str(plan!["name"]) }) : t("o10.movedLeft", { n: moved, left, plan: str(plan!["name"]) }));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("o10.movePriceDo")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-p`} label={t("o10.plan")}>
        <select id={`${id}-p`} className="in" value={planId} onChange={(e) => setPlanId(e.target.value)}>
          {plans.map((p) => (
            <option key={str(p["id"])} value={str(p["id"])}>
              {str(p["name"])} · {fmtMoney(Number(p["price"]), port.currency())}
            </option>
          ))}
        </select>
      </Field>
      <Field id={`${id}-n`} label={t("o10.newPrice", { currency: port.currency() })}>
        <input id={`${id}-n`} className="in m" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} />
      </Field>
      <Note>{t("o10.priceNotice", { n: paying })}</Note>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}

function PlanDialog({ port, d, plan, onClose, onDone }: { port: StaffPort; d: MembershipsData; plan: Row | null; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [v, setV] = useState<PlanInput>({
    name: str(plan?.["name"]),
    price: plan === null ? "" : String(Number(plan["price"])),
    covers: (str(plan?.["covers"]) || "collection") as PlanInput["covers"],
    credits: plan?.["credits"] === null || plan?.["credits"] === undefined ? "3" : String(plan["credits"]),
    description: str(plan?.["description"]),
    courses: plan === null ? [] : d.planCourses.filter((pc) => str(pc["plan_id"]) === str(plan["id"])).map((pc) => str(pc["course_id"])),
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const courses = d.courses.filter((c) => c["kind"] === "recorded" && c["state"] !== "retired");
  return (
    <Dialog
      title={plan === null ? t("o10.newPlan") : t("o10.editPlan", { plan: str(plan["name"]) })}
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
              savePlan(port, d, plan, v, t)
                .then((row) => {
                  say(t("o10.planSaved", { plan: str(row["name"]) }));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("o10.savePlan")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-n`} label={t("o10.plan")}>
        <input id={`${id}-n`} className="in" maxLength={80} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      </Field>
      {plan === null ? (
        <Field id={`${id}-p`} label={t("o10.newPrice", { currency: port.currency() })} hint={t("o10.monthly")}>
          <input id={`${id}-p`} className="in m" inputMode="decimal" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value.replace(/[^\d.]/g, "") })} />
        </Field>
      ) : (
        <p className="tiny">{t("o10.priceElsewhere")}</p>
      )}
      <Field id={`${id}-c`} label={t("o10.gives")}>
        <select id={`${id}-c`} className="in" value={v.covers} onChange={(e) => setV({ ...v, covers: e.target.value as PlanInput["covers"] })}>
          {(["all", "collection", "credits"] as const).map((k) => (
            <option key={k} value={k}>
              {t(`o10.covers.${k}` as MessageKey)}
            </option>
          ))}
        </select>
      </Field>
      {v.covers === "credits" ? (
        <Field id={`${id}-k`} label={t("o10.creditsPer")}>
          <input id={`${id}-k`} className="in m" inputMode="numeric" value={v.credits} onChange={(e) => setV({ ...v, credits: e.target.value.replace(/\D/g, "") })} />
        </Field>
      ) : null}
      {v.covers === "collection" ? (
        <fieldset className="col" style={{ border: "none", padding: 0, margin: 0, gap: 6 }}>
          <legend className="lbl" style={{ marginBottom: 6 }}>
            {t("o10.collection")}
          </legend>
          {courses.map((c) => {
            const cid = str(c["id"]);
            const on = v.courses.includes(cid);
            return (
              <label key={cid} className="row" style={{ gap: 8, cursor: "pointer" }}>
                <input type="checkbox" checked={on} onChange={() => setV({ ...v, courses: on ? v.courses.filter((x) => x !== cid) : [...v.courses, cid] })} />
                <span>{str(c["title"])}</span>
              </label>
            );
          })}
        </fieldset>
      ) : null}
      <Field id={`${id}-d`} label={t("o10.description")}>
        <input id={`${id}-d`} className="in" maxLength={300} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
      </Field>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}
