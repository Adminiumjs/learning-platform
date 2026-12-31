/**
 * S20m Account · money (P5 S20m) and its steps (P5 S20s): purchases with how
 * long each is yours and the refund rule as sold, the membership (cancel and
 * undo, change plan from the next renewal, change card), invoices, and the
 * withdrawal steps for a purchase or a membership still inside its 14 days.
 *
 * Served today: purchases and withdrawals already asked (`purchases`,
 * `withdrawals`), the membership through Adminium, and the invoices that bill
 * the person with their credit notes (the Fees part, on the Invoices add-on's
 * shape), each with D38's pause. Withdrawing waits on LA26 and says so.
 */
import { useState } from "react";

import { Tabs } from "../../../components/Tabs.tsx";
import { BillingFields } from "../../../components/BillingFields.tsx";
import { Btn, Chip, Field, Icon, Mono, Note, Radio } from "../../../components/ui.tsx";
import type { FeePaper, MyInvoice, MyMembership, PurchaseView, WithdrawalView } from "../../../data/port.ts";
import { dayOf, money, timeOf, yearsOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { billingRow, type Billing } from "../../../lib/billing.ts";
import type { MoneyTab } from "./Account.tsx";

type T = ReturnType<typeof useI18n>["t"];

export interface MemberCard {
  membership: MyMembership;
  planName: string;
  price: number | null;
  credits: number | null;
  /** Courses opened with credits, with the lessons done. */
  opened: { title: string; done: number | null; of: number | null }[];
  /** Plans it can change to from the next renewal. */
  plans: { id: string; name: string; price: number | null }[];
}

/** A membership still inside its 14 days, as the withdraw card lists it. */
export interface OpenMembership {
  id: string;
  planName: string;
  until: string;
  /** What comes back: the unused days (all of it when they had not asked to start), a renewal's unused days, or all of it (a recorded course in parts, not opened). */
  back: "days" | "renewal" | "all";
  /** Already ended: withdrawing only settles the money. */
  over?: boolean;
}

export interface MoneyProps {
  zone: string;
  currency: string;
  school: string;
  /** How long a bought course stays at least (`settings.keep_years`). */
  keepYears: number;
  name: string;
  tab: MoneyTab;
  purchases: readonly PurchaseView[];
  withdrawals: readonly WithdrawalView[];
  member: MemberCard | null;
  /** The memberships they can still withdraw from. */
  openMemberships?: readonly OpenMembership[];
  /** Any further membership they can still act on, a child's among them. */
  others?: readonly MemberCard[];
  /** null: invoices wait on the Invoices add-on. */
  invoices: readonly MyInvoice[] | null;
  onOpenInvoice: (paper: FeePaper) => void;
  /** Who the person's invoices are made out to; null: read yet, or the school makes none. */
  billing: Billing | null;
  onBilling: (billing: Billing) => void;
  /** Whether withdrawing can be sent here (LA26). */
  canWithdraw: boolean;
  sending: boolean;
  onTab: (tab: MoneyTab) => void;
  onCancel: (member: MemberCard) => void;
  onUndo: (member: MemberCard) => void;
  onChange: (member: MemberCard) => void;
  onCard: (member: MemberCard) => void;
  onWithdraw: (purchase: PurchaseView) => void;
  onWithdrawMembership?: (membership: OpenMembership) => void;
}

const useDay = (zone: string) => {
  const { locale } = useI18n();
  return (iso: string) => dayOf(locale, iso.length === 10 ? iso : zonedDay(iso, zone));
};

function Purchases({ zone, currency, school, keepYears, purchases }: Pick<MoneyProps, "zone" | "currency" | "school" | "keepYears" | "purchases">) {
  const { t, locale } = useI18n();
  const day = useDay(zone);
  return (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="mo-purchases">
      <h2 className="h3" id="mo-purchases">
        {t("acct.m.purchases")}
      </h2>
      {purchases.length === 0 ? (
        <p className="sub">{t("money.noPurchases")}</p>
      ) : (
        <div className="tbl-box" style={{ border: "none" }} tabIndex={0} role="region" aria-labelledby="mo-purchases">
          <table className="tbl" aria-labelledby="mo-purchases">
            <thead>
              <tr>
                <th scope="col">{t("money.what")}</th>
                <th scope="col">{t("money.howLong")}</th>
                <th scope="col">{t("money.rule")}</th>
                <th scope="col">
                  <span className="vh">{t("money.state")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    {p.title}
                    <br />
                    <span className="tiny" style={{ fontWeight: 400 }}>
                      {p.parts > 1 ? (
                        <>
                          {t("money.partOf", { n: p.partsPaid, of: p.parts })} · <Mono>{money(locale, p.currency || currency, p.lastPaid?.amount ?? p.price / p.parts)}</Mono> {t("money.paid")}
                          {p.lastPaid !== null ? <> {day(p.lastPaid.on)}</> : null}
                        </>
                      ) : (
                        <>
                          <Mono>{day(p.boughtAt)}</Mono> · <Mono>{money(locale, p.currency || currency, p.price)}</Mono>
                        </>
                      )}
                    </span>
                  </th>
                  <td>{p.until !== null ? t("money.until", { day: day(p.until) }) : t("money.whileOffered", { school, years: yearsOf(locale, keepYears) })}</td>
                  <td dir="auto">{p.refundRule ?? ""}</td>
                  <td>
                    {p.finished ? (
                      <Chip tone="t-pos">{t("money.finished")}</Chip>
                    ) : p.partsPaid < p.parts ? (
                      <Chip>{p.nextPartOn !== null ? t("money.nextPart", { n: p.partsPaid + 1, day: day(p.nextPartOn) }) : t("money.part", { n: p.partsPaid + 1 })}</Chip>
                    ) : p.withdrawUntil !== null ? (
                      <Chip tone="t-warn">{t("money.withdrawUntil", { day: day(p.withdrawUntil) })}</Chip>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** One withdrawal as P5 S20s Grace and Bruno draw it. */
export function WithdrawalNote({ zone, currency, w }: { zone: string; currency: string; w: WithdrawalView }) {
  const { t, locale } = useI18n();
  const day = useDay(zone);
  const eur = (n: number) => <Mono>{money(locale, currency, n)}</Mono>;
  return (
    <div className="col" style={{ gap: 8 }}>
      <b>{w.title}</b>
      {w.kind === "service" && w.sessionsHad !== null && w.sessionsOf !== null ? (
        <>
          <p className="sub">{t("money.sessionsHeld", { n: w.sessionsHad, of: w.sessionsOf })}</p>
          <dl className="kv">
            <dt>{t("money.keptFor", { n: w.sessionsHad })}</dt>
            <dd>{eur(w.kept)}</dd>
            <dt>{t("money.backBy", { day: day(w.refundBy) })}</dt>
            <dd>{eur(w.refund)}</dd>
          </dl>
          {w.refundedAt !== null ? (
            <Note tone="t-pos" icon="circle-check">
              {t("money.refundedOn")} <Mono>{day(w.refundedAt)}</Mono>.
            </Note>
          ) : null}
        </>
      ) : (
        <Note tone={w.state === "refunded" ? "t-pos" : "t-info"} icon="circle-check">
          {t("money.received")}{" "}
          <Mono>
            {day(w.receivedAt)} {timeOf(locale, w.receivedAt, zone)}
          </Mono>
          {w.refundedAt !== null ? (
            <>
              {" · "}
              {t("money.refunded")} <Mono>{day(w.refundedAt)}</Mono>. {eur(w.refund)} {t("money.backWord")}
            </>
          ) : (
            <>
              {" · "}
              {t("money.refundBy", { day: day(w.refundBy) })} {eur(w.refund)} {t("money.backWord")}
            </>
          )}
        </Note>
      )}
    </div>
  );
}

function Withdraw({ zone, currency, purchases, withdrawals, openMemberships = [], canWithdraw, sending, onWithdraw, onWithdrawMembership }: Pick<MoneyProps, "zone" | "currency" | "purchases" | "withdrawals" | "openMemberships" | "canWithdraw" | "sending" | "onWithdraw" | "onWithdrawMembership">) {
  const { t } = useI18n();
  const day = useDay(zone);
  const open = purchases.filter((p) => p.withdrawUntil !== null);
  return (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="mo-withdraw">
      <h2 className="h3" id="mo-withdraw">
        {t("acct.m.withdraw")}
      </h2>
      <p className="sub">{t("money.withdrawIntro")}</p>
      {open.length === 0 ? (
        openMemberships.length > 0 ? null : (
          <Note tone="t-n" icon="info">
            {t("money.noneOpen")}
            {purchases.some((p) => p.partsPaid > 1) ? ` ${t("money.partNotPurchase")}` : ""}
          </Note>
        )
      ) : canWithdraw ? (
        <div className="row">
          <Btn kind="primary" onClick={() => onWithdraw(open[0]!)}>
            {t("money.startWithdraw")}
          </Btn>
        </div>
      ) : (
        <Note tone="t-info" icon="info">
          {t("money.withdrawByForm")}
        </Note>
      )}
      {openMemberships.map((m) => (
        <div key={m.id} className="card pad-s col" style={{ gap: 8 }}>
          <div className="row wrap">
            <b className="grow">{t("money.memberTitle", { plan: m.planName })}</b>
            <Chip tone="t-warn">{t("money.withdrawUntil", { day: day(m.until) })}</Chip>
          </div>
          <div className="row">
            <Btn small disabled={sending} onClick={() => onWithdrawMembership?.(m)}>
              {t("money.withdrawMember")}
            </Btn>
          </div>
        </div>
      ))}
      {withdrawals.map((w) => (
        <div key={w.id} className="card pad-s">
          <WithdrawalNote zone={zone} currency={currency} w={w} />
        </div>
      ))}
    </section>
  );
}

function Membership({ id = "mo-member", zone, currency, member, sending, onCancel, onUndo, onChange, onCard }: Pick<MoneyProps, "zone" | "currency" | "member" | "sending" | "onCancel" | "onUndo" | "onChange" | "onCard"> & { id?: string }) {
  const { t, locale } = useI18n();
  const day = useDay(zone);
  if (member === null)
    return (
      <section className="card pad col" style={{ gap: 8 }} aria-labelledby={id}>
        <h2 className="h3" id={id}>
          {t("acct.m.membership")}
        </h2>
        <p className="sub">{t("money.noMembership")}</p>
      </section>
    );
  const m = member.membership;
  return (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby={id}>
      <div className="row">
        <h2 className="h3 grow" id={id}>
          {t("money.memberTitle", { plan: member.planName })}
        </h2>
        {m.ending ? <Chip tone="t-warn">{t("money.ending")}</Chip> : m.current ? <Chip tone="t-pos">{t("money.current")}</Chip> : <Chip>{t("money.lapsed")}</Chip>}
      </div>
      <p>
        {m.paidThrough !== null ? (
          <>
            {t("money.paidThrough")} <Mono>{day(m.paidThrough)}</Mono>
          </>
        ) : null}
        {m.renewsAt !== null ? (
          <>
            {" · "}
            {t("money.renews")} <Mono>{day(m.renewsAt)}</Mono>
            {member.price !== null ? (
              <>
                {" · "}
                <Mono>{money(locale, currency, member.price)}</Mono>
              </>
            ) : null}
          </>
        ) : null}
      </p>
      {m.ending && m.endsAt !== null ? (
        <Note tone="t-n" icon="circle-check">
          {t("money.endsOn")} <Mono>{day(m.endsAt)}</Mono>.
        </Note>
      ) : null}
      {m.creditsLeft !== null && member.credits !== null ? (
        <p>
          {t("money.creditsLeft", { n: m.creditsLeft, of: member.credits })}
          {m.paidThrough !== null ? (
            <>
              , {t("money.creditsUntil")} <Mono>{day(m.paidThrough)}</Mono>
            </>
          ) : null}
        </p>
      ) : null}
      {m.nextPlanId !== null ? <p className="tiny">{t("money.nextPlan", { plan: member.plans.find((p) => p.id === m.nextPlanId)?.name ?? "" })}</p> : null}
      {member.opened.length > 0 ? (
        <>
          <h3 className="h3">{t("money.opened")}</h3>
          {member.opened.map((o) => (
            <div key={o.title} className="row">
              <Icon name="mail" size={17} style={{ color: "var(--accent)" }} />
              <span className="grow">
                {o.title}
                {o.done !== null && o.of !== null ? (
                  <>
                    {" · "}
                    {t("money.lessonOf", { n: o.done, of: o.of })}
                  </>
                ) : null}
              </span>
              <Chip tone="t-acc">{t("money.whileCurrent")}</Chip>
            </div>
          ))}
        </>
      ) : null}
      <div className="row wrap">
        {m.can.change && member.plans.length > 0 ? (
          <Btn small onClick={() => onChange(member)}>
            {t("money.changePlan")}
          </Btn>
        ) : null}
        {m.can.manage ? (
          <Btn small onClick={() => onCard(member)}>
            {t("money.changeCard")}
          </Btn>
        ) : null}
        {m.can.cancel ? (
          <Btn small kind="danger" disabled={sending} onClick={() => onCancel(member)}>
            {t("money.cancel")}
          </Btn>
        ) : null}
        {m.can.undo ? (
          <Btn small disabled={sending} onClick={() => onUndo(member)}>
            {t("money.undo")}
          </Btn>
        ) : null}
      </div>
      {m.can.cancel ? <p className="tiny">{t("money.cancelAnyTime")}</p> : null}
    </section>
  );
}

/** Under an invoice: its printed paper, D38's pause (paused now, or when it would be) and the credit notes on it. */
export function InvoiceNotes({ invoice, zone, currency, onOpen }: { invoice: MyInvoice; zone: string; currency: string; onOpen: (paper: FeePaper) => void }) {
  const { t, locale } = useI18n();
  const day = useDay(zone);
  const today = zonedDay(new Date().toISOString(), zone);
  const paused = invoice.pauses === true && invoice.due !== null && invoice.due < today;
  return (
    <>
      {invoice.id !== undefined ? (
        <p>
          <button type="button" className="link" aria-label={t("money.openInvoiceNo", { no: invoice.no })} onClick={() => onOpen(invoice)}>
            {t("money.openInvoice")}
          </button>
        </p>
      ) : null}
      {invoice.pauses === true && invoice.due !== null && invoice.state !== "void" ? (
        <Note tone={paused ? "t-warn" : "t-n"} icon={paused ? "lock" : "info"}>
          {paused ? t("money.pausedNow") : t("money.pausesOn", { day: day(invoice.due) })}
        </Note>
      ) : null}
      {(invoice.credits ?? []).map((c) => (
        <p key={c.no} className="tiny">
          {c.id === undefined ? (
            t("money.creditNote", { no: c.no, amount: money(locale, currency, c.amount) })
          ) : (
            <button type="button" className="link" onClick={() => onOpen({ id: c.id!, no: c.no, credit: true })}>
              {t("money.creditNote", { no: c.no, amount: money(locale, currency, c.amount) })}
            </button>
          )}
          {c.why !== null ? ` · ${c.why}` : ""}
        </p>
      ))}
    </>
  );
}

function Invoices({ zone, currency, invoices, onOpenInvoice }: Pick<MoneyProps, "zone" | "currency" | "invoices" | "onOpenInvoice">) {
  const { t, locale } = useI18n();
  const day = useDay(zone);
  return (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="mo-invoices">
      <h2 className="h3" id="mo-invoices">
        {t("acct.m.invoices")}
      </h2>
      {invoices === null ? (
        <Note tone="t-n" icon="info">
          {t("money.invoicesSoon")}
        </Note>
      ) : invoices.length === 0 ? (
        <p className="sub">{t("money.noInvoices")}</p>
      ) : (
        <div className="tbl-box" style={{ border: "none" }} tabIndex={0} role="region" aria-labelledby="mo-invoices">
          <table className="tbl" aria-labelledby="mo-invoices">
            <thead>
              <tr>
                <th scope="col">{t("money.invoice")}</th>
                <th scope="col">{t("money.what")}</th>
                <th scope="col">{t("money.amount")}</th>
                <th scope="col">
                  <span className="vh">{t("money.state")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.no}>
                  <th scope="row">
                    <Mono>{i.no}</Mono>
                  </th>
                  <td>
                    {i.what}
                    <InvoiceNotes invoice={i} zone={zone} currency={currency} onOpen={onOpenInvoice} />
                  </td>
                  <td>
                    <Mono>{money(locale, currency, i.amount)}</Mono>
                  </td>
                  <td>{i.state === "void" ? <Chip>{t("money.voidChip")}</Chip> : i.state === "paid" ? <Chip tone="t-pos">{i.paid !== null ? t("money.paidOn", { day: day(i.paid) }) : t("money.paidChip")}</Chip> : <Chip tone="t-warn">{i.due !== null ? t("money.dueOn", { day: day(i.due) }) : t("money.dueChip")}</Chip>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Whom the next invoices are made out to: the person writes it here, and an invoice already sent keeps what it says. */
function InvoiceDetails({ billing, sending, onSave }: { billing: Billing; sending: boolean; onSave: (billing: Billing) => void }) {
  const { t } = useI18n();
  const [form, setForm] = useState(billing);
  const changed = JSON.stringify(billingRow(form)) !== JSON.stringify(billingRow(billing));
  return (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="mo-bill">
      <h2 className="h3" id="mo-bill">
        {t("bill.title")}
      </h2>
      <p className="sub">{t("bill.intro")}</p>
      <form
        className="col"
        style={{ gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) onSave(form);
        }}
      >
        <BillingFields value={form} onChange={setForm} own />
        {changed ? (
          <div className="row">
            <Btn small kind="primary" type="submit" disabled={sending}>
              {t("acct.save")}
            </Btn>
          </div>
        ) : null}
      </form>
    </section>
  );
}

export const moneyTabs = (t: T): { key: MoneyTab; label: string }[] => [
  { key: "purchases", label: t("money.tabPurchases") },
  { key: "membership", label: t("money.tabMembership") },
  { key: "invoices", label: t("money.tabInvoices") },
  { key: "withdraw", label: t("money.tabWithdraw") },
];

export default function Money(props: MoneyProps) {
  const { tab, onTab } = props;
  const { t } = useI18n();
  const purchases = <Purchases zone={props.zone} currency={props.currency} school={props.school} keepYears={props.keepYears} purchases={props.purchases} />;
  const withdraw = <Withdraw {...props} />;
  const member = (
    <>
      <Membership {...props} />
      {(props.others ?? []).map((one) => (
        <Membership key={one.membership.id} {...props} id={`mo-member-${one.membership.id}`} member={one} />
      ))}
    </>
  );
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">{t("money.title")}</h1>
      <Tabs id="mo" label={t("money.title")} items={moneyTabs(t)} selected={tab} onSelect={onTab} />
      <div role="tabpanel" id="mo-panel" aria-labelledby={`mo-${tab}`}>
        {tab === "purchases" ? (
          <div className="money-grid">
            <div className="col" style={{ gap: 16 }}>
              {purchases}
              {withdraw}
            </div>
            <div className="col" style={{ gap: 16 }}>{member}</div>
          </div>
        ) : tab === "membership" ? (
          <div className="money-one col" style={{ gap: 16 }}>{member}</div>
        ) : tab === "invoices" ? (
          <div className="money-one col" style={{ gap: 16 }}>
            <Invoices zone={props.zone} currency={props.currency} invoices={props.invoices} onOpenInvoice={props.onOpenInvoice} />
            {props.billing !== null ? <InvoiceDetails billing={props.billing} sending={props.sending} onSave={props.onBilling} /> : null}
          </div>
        ) : (
          <div className="money-one">{withdraw}</div>
        )}
      </div>
    </div>
  );
}

/** S20s Cancel 1: the day it ends, what closes then. */
export function CancelSheet({ zone, member, sending, onKeep, onCancel }: { zone: string; member: MemberCard; sending: boolean; onKeep: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  const day = useDay(zone);
  const ends = member.membership.cancelTakesAt ?? member.membership.paidThrough;
  return (
    <div className="col" style={{ gap: 12 }}>
      <h2 className="h2" id="sheet-title">
        {t("money.cancelTitle")}
      </h2>
      <p className="sub">
        {t("money.cancelEnds")} <Mono>{ends === null ? "" : day(ends)}</Mono>
        {t("money.cancelPaid")}
        {member.opened.length > 0 ? ` ${t("money.cancelCloses", { titles: member.opened.map((o) => o.title).join(", ") })}` : ""}
      </p>
      <div className="row wrap" style={{ justifyContent: "flex-end" }}>
        <Btn kind="quiet" onClick={onKeep}>
          {t("money.keepMember")}
        </Btn>
        <Btn kind="danger" disabled={sending} onClick={onCancel}>
          {ends === null ? t("money.cancel") : t("money.cancelOn", { day: day(ends) })}
        </Btn>
      </div>
    </div>
  );
}

/** Withdraw from a membership: what ends, what comes back, and the one press that declares it. */
export function WithdrawMembershipSheet({ membership, sending, onKeep, onWithdraw }: { membership: OpenMembership; sending: boolean; onKeep: () => void; onWithdraw: () => void }) {
  const { t } = useI18n();
  return (
    <div className="col" style={{ gap: 12 }}>
      <h2 className="h2" id="sheet-title">
        {t("money.withdrawMember")}
      </h2>
      <b>{membership.planName}</b>
      <p className="sub">
        {membership.over === true ? t("money.memberBackOver") : membership.back === "all" ? t("money.partsBackAll") : t("money.memberBack")}
        {membership.over !== true && membership.back === "days" ? ` ${t("money.memberBackAll")}` : ""}
      </p>
      <div className="row wrap" style={{ justifyContent: "flex-end" }}>
        <Btn kind="quiet" onClick={onKeep}>
          {t("money.notNow")}
        </Btn>
        <Btn kind="primary" disabled={sending} onClick={onWithdraw}>
          {t("money.withdrawNow")}
        </Btn>
      </div>
    </div>
  );
}

/** Change plan from the next renewal. */
export function ChangeSheet({ zone, currency, member, sending, onKeep, onChange }: { zone: string; currency: string; member: MemberCard; sending: boolean; onKeep: () => void; onChange: (planId: string) => void }) {
  const { t, locale } = useI18n();
  const day = useDay(zone);
  const [pick, setPick] = useState(member.plans[0]?.id ?? "");
  const renews = member.membership.renewsAt;
  return (
    <div className="col" style={{ gap: 12 }}>
      <h2 className="h2" id="sheet-title">
        {t("money.changeTitle")}
      </h2>
      {renews !== null ? (
        <p className="sub">
          {t("money.changeFrom")} <Mono>{day(renews)}</Mono>.
        </p>
      ) : null}
      <fieldset className="col qset" style={{ gap: 8 }}>
        <legend className="lbl">{t("money.plan")}</legend>
        {member.plans.map((p) => (
          <Radio key={p.id} name="plan" checked={pick === p.id} onChange={() => setPick(p.id)} label={p.name} {...(p.price !== null ? { sub: money(locale, currency, p.price) } : {})} />
        ))}
      </fieldset>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Btn kind="quiet" onClick={onKeep}>
          {t("money.keepPlan")}
        </Btn>
        <Btn kind="primary" disabled={sending || pick === ""} onClick={() => onChange(pick)}>
          {t("money.changeNow")}
        </Btn>
      </div>
    </div>
  );
}

/** S20s Withdraw 1–3: your details, confirm, received. */
export function WithdrawSteps({ zone, currency, name, open, sending, done, onSend, onClose }: { zone: string; currency: string; name: string; open: readonly PurchaseView[]; sending: boolean; done: WithdrawalView | null; onSend: (p: PurchaseView, name: string) => void; onClose: () => void }) {
  const { t, locale } = useI18n();
  const day = useDay(zone);
  const [step, setStep] = useState<1 | 2>(1);
  const [who, setWho] = useState(name);
  const [pick, setPick] = useState(open[0]?.id ?? "");
  const p = open.find((x) => x.id === pick);
  const at = done !== null ? 3 : step;
  const steps = [t("money.step1"), t("money.step2"), t("money.step3")];
  return (
    <div className="col" style={{ gap: 12 }}>
      <h2 className="h2" id="sheet-title">
        {t("acct.m.withdraw")}
      </h2>
      <ol className="steps tiny">
        {steps.map((s, i) => (
          <li key={s} aria-current={at === i + 1 ? "step" : undefined}>
            {at > i + 1 ? `✓ ${s}` : at === i + 1 ? <b>{`${String(i + 1)} ${s}`}</b> : `${String(i + 1)} ${s}`}
          </li>
        ))}
      </ol>
      {done !== null ? (
        <>
          <WithdrawalNote zone={zone} currency={currency} w={done} />
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn kind="primary" onClick={onClose}>
              {t("money.done")}
            </Btn>
          </div>
        </>
      ) : step === 1 ? (
        <form
          className="col"
          style={{ gap: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (who.trim() !== "" && p !== undefined) setStep(2);
          }}
        >
          <Field id="wd-n" label={t("acct.name")}>
            <input id="wd-n" className="in" value={who} onChange={(e) => setWho(e.target.value)} autoComplete="name" required />
          </Field>
          <Field id="wd-p" label={t("money.purchase")}>
            <select id="wd-p" className="in" value={pick} onChange={(e) => setPick(e.target.value)}>
              {open.map((x) => (
                <option key={x.id} value={x.id}>
                  {`${x.title} · ${day(x.boughtAt)} · ${t("money.untilShort", { day: day(x.withdrawUntil!) })}`}
                </option>
              ))}
            </select>
          </Field>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <Btn kind="quiet" onClick={onClose}>
              {t("money.notNow")}
            </Btn>
            <Btn kind="primary" type="submit">
              {t("money.next")}
            </Btn>
          </div>
        </form>
      ) : p !== undefined ? (
        <>
          {p.kept > 0 ? (
            <p className="sub">
              {t("money.partBack", { had: p.sessionsHad ?? 0, of: p.sessionsOf ?? 0, kept: money(locale, p.currency || currency, p.kept), refund: money(locale, p.currency || currency, p.refund) })}
            </p>
          ) : (
            <p className="sub">
              {t("money.allBack1")} <Mono>{money(locale, p.currency || currency, p.refund)}</Mono> {t("money.allBack2")}
            </p>
          )}
          <div className="row" style={{ justifyContent: "space-between" }}>
            <Btn kind="quiet" onClick={() => setStep(1)}>
              {t("money.back")}
            </Btn>
            <Btn kind="primary" disabled={sending} onClick={() => onSend(p, who)}>
              {t("money.withdrawNow")}
            </Btn>
          </div>
        </>
      ) : null}
    </div>
  );
}
