/**
 * O6 Earnings and payouts (finance and the head; an instructor sees their own; comp P5 O6 and O6s, `designs/plan-92/
 * build/p5.mjs:81–96`). The Earnings add-on's block: a payee's append-only lines for a month, the membership share
 * per member without names, statements, a payout in two steps, a correction line, and the monthly check. Everything
 * goes through `staff/earnings.ts`, the one seam onto the add-on (D48; LA21): on live it reads Earnings' tables, and a
 * statement, a payout or a correction shows only to someone holding Earnings' own "Earnings · finance" role; anyone
 * else reads who records them. Without Earnings, the screen says so.
 * Map: `workplan/92-t16/9-o6.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/messages.ts";
import { addStatement, appendLine, closeMonth, earningsOf, fileCorrection, filePayout, fileStatement, loadEarnings, monthOf, rightsOf, sumOf, type Earnings as Block, type Line, type Statement } from "../../staff/earnings.ts";
import { Page, Picker } from "../../staff/Frame.tsx";
import { fmtDay, fmtMoney } from "../../staff/format.ts";
import { Btn, Card, Chip, Dialog, Field, Loading, Note, NotYet, Table, type Tone } from "../../staff/parts.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";
import { AffiliatesSection, type AffData } from "./Affiliates.tsx";

const KIND_TONE: Record<string, Tone> = { sale: "t-pos", refund: "t-danger", "membership share": "t-acc", payout: "t-n", referral: "t-pos", refused: "t-warn", correction: "t-warn" };
const KIND_KEY: Record<string, MessageKey> = { sale: "o6.k.sale", refund: "o6.k.refund", "membership share": "o6.k.share", payout: "o6.k.payout", referral: "o6.k.referral", refused: "o6.k.refused", correction: "o6.k.correction" };

export const linesFor = (e: Block, payee: string, month: string) => e.lines.filter((l) => l.payee === payee && monthOf(l.date) === month).sort((a, b) => a.date.localeCompare(b.date) || Number(a.id.slice(1)) - Number(b.id.slice(1)));
/** The month's members in this payee's share, numbered in the order the add-on lists them: no names (D58). */
export const sharesFor = (e: Block, payee: string, month: string) => e.shares.filter((s) => s.month === month && payee in s.lessons);
export const statementFor = (e: Block, payee: string, month: string) => e.statements.find((s) => s.payee === payee && s.month === month);
/** What the month's lines come to: the statement's amount. Payouts and earlier corrections are not earnings. */
export const earnedIn = (e: Block, payee: string, month: string) => sumOf(linesFor(e, payee, month).filter((l) => l.kind !== "payout"));
/** The payout line that paid a statement: it names the statement, or (lines from before statements had numbers) pays its amount after it was issued. */
export const paidFor = (e: Block, st: Statement) => e.lines.find((l) => l.payee === st.payee && l.kind === "payout" && (l.ref.startsWith(st.no) || (l.amount === -st.amount && l.date >= st.issued)));
const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase() + s.slice(1);

function mayIssue(e: Block, payee: string, month: string, t: T): number {
  if (statementFor(e, payee, month) !== undefined) throw new Error(t("o6.alreadyIssued"));
  const amount = earnedIn(e, payee, month);
  if (amount <= 0) throw new Error(t("o6.nothingToState"));
  return amount;
}
function mayPay(port: StaffPort, e: Block, st: Statement, on: string, t: T): void {
  if (paidFor(e, st) !== undefined) throw new Error(t("o6.alreadyPaid"));
  const payee = e.payees.find((p) => p.id === st.payee);
  if (payee?.tax === null || payee?.tax === undefined || payee.tax.startsWith("Not yet")) throw new Error(t("o6.needTax", { name: payee?.name ?? st.payee }));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || on > port.today()) throw new Error(t("o6.payDay"));
}
function mayCorrect(amount: number, why: string, t: T): void {
  if (!Number.isFinite(amount) || amount === 0) throw new Error(t("o6.needAmount"));
  if (why.trim() === "") throw new Error(t("o6.needWhy"));
}

export function issueStatement(port: StaffPort, e: Block, payee: string, month: string, t: T): Statement {
  const amount = mayIssue(e, payee, month, t);
  const n = e.statements.length + 9;
  return addStatement(port, { no: `TSR-SB-${month.slice(0, 4)}-${String(n).padStart(4, "0")}`, payee, month, issued: port.today(), kind: "self-billed invoice", amount });
}
export function recordPayout(port: StaffPort, e: Block, st: Statement, on: string, way: string, t: T): Line {
  mayPay(port, e, st, on, t);
  return appendLine(port, { payee: st.payee, date: on, kind: "payout", course: null, ref: `${st.no} · ${way}`, amount: -st.amount, member: null, why: null });
}
export function addCorrection(port: StaffPort, payee: string, amount: number, why: string, t: T): Line {
  mayCorrect(amount, why, t);
  return appendLine(port, { payee, date: port.today(), kind: "correction", course: null, ref: why.trim().slice(0, 140), amount: Math.round(amount * 100) / 100, member: null, why: why.trim() });
}

/**
 * The same three writes on whichever source: the sample's in memory; on live, a row of Earnings' table (Earnings
 * numbers a statement and writes every line). Each answers what to say.
 */
export async function issue(port: StaffPort, e: Block, payee: string, month: string, t: T): Promise<string> {
  if (port.source === "sample") return t("o6.issued", { no: issueStatement(port, e, payee, month, t).no });
  mayIssue(e, payee, month, t);
  const row = await fileStatement(port, payee, month);
  return t("o6.issued", { no: String(row["number"] ?? "") });
}
export async function pay(port: StaffPort, e: Block, st: Statement, on: string, way: string, t: T): Promise<void> {
  if (port.source === "sample") {
    recordPayout(port, e, st, on, way, t);
    return;
  }
  mayPay(port, e, st, on, t);
  await filePayout(port, st, on, way === t("o6.cashOutside"));
}
export async function correct(port: StaffPort, payee: string, amount: number, why: string, t: T): Promise<void> {
  if (port.source === "sample") {
    addCorrection(port, payee, amount, why, t);
    return;
  }
  mayCorrect(amount, why, t);
  await fileCorrection(port, payee, Math.round(amount * 100) / 100, why.trim());
}

const monthName = (month: string, locale = "en-US") => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T12:00:00Z`));

type Props = ScreenProps & { payout?: 0 | 1 | 2; payee?: string; affiliates?: AffData };

export default function Earnings(props: Props) {
  const { port, affiliates } = props;
  const { t } = useI18n();
  const own = port.me().role === "instructor";
  const title = own ? t("o6.mine") : t("staffnav.earnings");
  // The sample's block at once; Earnings' tables on live, read again after each write.
  const [e, setE] = useState<Block | null | undefined>(() => (port.source === "sample" ? earningsOf(port) : undefined));
  const [reads, setReads] = useState(0);
  useEffect(() => {
    if (port.source === "sample") return;
    let gone = false;
    loadEarnings(port).then(
      (block) => !gone && setE(block),
      () => !gone && setE(null),
    );
    return () => {
      gone = true;
    };
  }, [port, reads]);

  if (e === undefined)
    return (
      <Page title={title}>
        <Loading />
      </Page>
    );
  if (e === null)
    return (
      <Page title={title}>
        <Card>
          <NotYet what={t("o6.addOn")} />
        </Card>
        {own ? null : <AffiliatesSection port={port} {...(affiliates === undefined ? {} : { preload: affiliates })} />}
      </Page>
    );
  return <Board {...props} e={e} reload={() => setReads((n) => n + 1)} />;
}

function Board({ port, payout: startPayout = 0, payee: startPayee, affiliates, e, reload }: Props & { e: Block; reload: () => void }) {
  const { t, locale } = useI18n();
  const me = port.me();
  const own = me.role === "instructor";
  const title = own ? t("o6.mine") : t("staffnav.earnings");
  const [, setTick] = useState(0);
  const refresh = () => (port.source === "sample" ? setTick((n) => n + 1) : reload());
  const months = e === null ? [] : [...new Set(e.lines.map((l) => monthOf(l.date)))].sort();
  const [month, setMonth] = useState<string>(() => months.find((m) => m < monthOf(port.today())) ?? months.at(-1) ?? monthOf(port.today()));
  // An instructor reads their own payee alone: the sample names it by their id, Earnings by its row.
  const [payee, setPayee] = useState<string>(startPayee ?? (own ? (e.payees.find((p) => p.id === me.id)?.id ?? e.payees[0]?.id ?? "") : (e.payees[0]?.id ?? "")));
  const [payout, setPayout] = useState<0 | 1 | 2>(startPayout);
  const [correcting, setCorrecting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const money = (n: number) => fmtMoney(n, port.currency());
  const zone = port.zone();
  const who = e.payees.find((p) => p.id === payee);
  const lines = linesFor(e, payee, month);
  const shares = sharesFor(e, payee, month);
  const st = statementFor(e, payee, month);
  const picker = <Picker label={t("o6.month")} value={month} options={months.map((m) => ({ key: m, label: own ? monthName(m, locale) : t("o6.allPayees", { month: monthName(m, locale) }) }))} onPick={setMonth} />;
  // Each write is a row of Earnings' table, its own role's to add (`staff/earnings.ts`).
  const rights = rightsOf(port);
  const writes = rights.issue || rights.pay || rights.correct;
  const memberNo = new Map(shares.map((s, i) => [s.member, i + 1]));

  const linesCard = (
    <Card
      title={t("o6.lines", { name: who?.name ?? payee })}
      right={
        <span className="row" style={{ gap: 8 }}>
          {!own && e.payees.length > 1 ? (
            <select className="in" aria-label={t("o6.payee")} style={{ minHeight: 32, width: "auto" }} value={payee} onChange={(ev) => setPayee(ev.target.value)}>
              {e.payees.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : null}
          <Chip icon="lock">{t("o6.appendOnly")}</Chip>
        </span>
      }
    >
      {lines.length === 0 ? (
        <p className="tiny">{t("o6.noLines")}</p>
      ) : (
        <Table
          label={t("o6.ledger")}
          cols={[t("o6.date"), t("o6.kind"), t("o6.source"), t("o6.amount")]}
          rowKey={(i) => lines[i]!.id}
          rows={lines.map((l) => [
            <span className="m">{fmtDay(l.date, zone)}</span>,
            <Chip tone={KIND_TONE[l.kind] ?? "t-n"}>{t(KIND_KEY[l.kind] ?? "o6.k.sale")}</Chip>,
            l.kind === "membership share" ? t("o6.memberN", { n: memberNo.get(l.member ?? "") ?? 0, month: l.ref.split(" · ")[1] ?? month }) : l.why !== null && l.kind === "refused" ? `${l.ref} · ${l.why}` : l.ref,
            <span className="m" style={{ color: l.amount < 0 ? "var(--danger)" : undefined }}>
              {money(l.amount)}
            </span>,
          ])}
        />
      )}
      {writes ? (
        <div className="row wrap">
          {rights.issue ? (
            <Btn
              small
              icon="file-text"
              disabled={st !== undefined}
              onClick={() => {
                setProblem(null);
                issue(port, e, payee, month, t).then(
                  (said) => {
                    say(said);
                    refresh();
                  },
                  (err: unknown) => setProblem(err instanceof Error ? err.message : String(err)),
                );
              }}
            >
              {t("o6.issue")}
            </Btn>
          ) : null}
          {rights.pay ? (
            <Btn small disabled={st === undefined || paidFor(e, st) !== undefined} onClick={() => setPayout(1)}>
              {t("o6.recordPayout")}
            </Btn>
          ) : null}
          {rights.correct ? (
            <Btn kind="quiet" small onClick={() => setCorrecting(true)}>
              {t("o6.addCorrection")}
            </Btn>
          ) : null}
        </div>
      ) : null}
      {!own && !(rights.issue && rights.pay && rights.correct) ? <p className="tiny">{t("o6.byEarningsRole")}</p> : null}
      <p className="tiny">{t("o6.correctionLine")}</p>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Card>
  );

  const shareCard = (
    <Card title={t("o6.shareTitle", { month: monthName(month, locale).split(" ")[0]! })}>
      {shares.length === 0 ? <p className="tiny">{port.source === "sample" ? t("o6.noShares") : t("o6.sharesWait")}</p> : null}
      {shares.map((s, i) => (
        <div key={s.member} className="card pad-s">
          <p>
            <b>{t("o6.memberN", { n: i + 1, month: "" }).replace(/ · $/, "")}:</b> {t("o6.shareLine1", { part: money(s.part), gross: money(s.gross) })} <span className="m">{s.lessons[payee] ?? 0}</span> {t("o6.shareLine2")} <span className="m">{s.total}</span> {t("o6.shareLine3")} <b className="m">{money(s.amounts[payee] ?? 0)}</b>.
          </p>
        </div>
      ))}
      {e.rule !== "" ? (
        <p className="tiny">
          {t("o6.rule")} {e.rule}
        </p>
      ) : null}
      {(e.open ?? []).length > 0 ? (
        <Note tone="t-warn" icon="lock-open">
          {t("o6.open", { n: (e.open ?? []).reduce((a, o) => a + o.count, 0) })}
        </Note>
      ) : null}
      {rights.issue
        ? (e.open ?? []).map((o) =>
            o.over ? (
              <Btn
                key={o.month}
                small
                icon="lock"
                onClick={() => {
                  setProblem(null);
                  closeMonth(port, o.month).then(
                    (n) => {
                      say(t("o6.closed", { month: monthName(o.month, locale), n }));
                      refresh();
                    },
                    (err: unknown) => setProblem(err instanceof Error ? err.message : String(err)),
                  );
                }}
              >
                {t("o6.closeMonth", { month: monthName(o.month, locale) })}
              </Btn>
            ) : (
              <p key={o.month} className="tiny">
                {t("o6.closeFrom", { month: monthName(o.month, locale) })}
              </p>
            ),
          )
        : null}
      {e.openChecks?.includes(month) ? (
        <Note tone="t-warn" icon="scale">
          {t("o6.openCheck", { month: monthName(month, locale).split(" ")[0]! })}
        </Note>
      ) : e.checked.includes(month) ? (
        <Note tone="t-pos" icon="scale">
          {t("o6.checked", { month: monthName(month, locale).split(" ")[0]! })}
        </Note>
      ) : e.differs?.[month] !== undefined ? (
        <Note tone="t-danger" icon="scale">
          {t("o6.differs", { month: monthName(month, locale).split(" ")[0]!, lines: money(e.differs[month].lines), paid: money(e.differs[month].paid) })}
        </Note>
      ) : (
        <Note tone="t-warn" icon="scale">
          {t("o6.notChecked")}
        </Note>
      )}
    </Card>
  );

  const statementCard = (
    <Card title={t("o6.statement")} right={st !== undefined ? <span className="m">{st.no}</span> : undefined}>
      {st === undefined ? (
        <p className="tiny">{t("o6.noStatement")}</p>
      ) : (
        <>
          <p>
            {t("o6.selfBilled", { month: monthName(st.month, locale).split(" ")[0]! })} · <b className="m">{money(st.amount)}</b> · {t("o6.issuedOn")} <span className="m">{fmtDay(st.issued, zone)}</span>
          </p>
          {paidFor(e, st) !== undefined ? (
            <p>
              {t("o6.paidOn")} <span className="m">{fmtDay(paidFor(e, st)!.date, zone)}</span> {t("o6.paidBy", { way: lowerFirst(paidFor(e, st)!.ref.split(" · ").slice(1).join(" · ") || t("o6.outside")) })}
            </p>
          ) : (
            <p className="tiny">{t("o6.notPaid")}</p>
          )}
        </>
      )}
      <p className="tiny">
        {t("o6.tax")} {who?.tax ?? "—"}
      </p>
    </Card>
  );

  return (
    <Page title={title} picker={picker}>
      {own ? (
        <div className="s-cols r14">
          {linesCard}
          {statementCard}
        </div>
      ) : (
        <div className="s-cols r14">
          {linesCard}
          <div className="col" style={{ gap: 16 }}>
            {shareCard}
            {statementCard}
          </div>
        </div>
      )}
      {own ? null : <AffiliatesSection port={port} {...(affiliates === undefined ? {} : { preload: affiliates })} />}
      {payout !== 0 && st !== undefined ? <PayoutDialog port={port} e={e} st={st} name={who?.name ?? payee} step={payout} onClose={() => setPayout(0)} onDone={refresh} /> : null}
      {correcting ? <CorrectionDialog port={port} payee={payee} name={who?.name ?? payee} onClose={() => setCorrecting(false)} onDone={refresh} /> : null}
    </Page>
  );
}

function PayoutDialog({ port, e, st, name, step: startStep, onClose, onDone }: { port: StaffPort; e: Block; st: Statement; name: string; step: 1 | 2; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [step, setStep] = useState<1 | 2>(startStep);
  const [on, setOn] = useState(port.today());
  const [way, setWay] = useState(t("o6.outside"));
  const [problem, setProblem] = useState<string | null>(null);
  const money = (n: number) => fmtMoney(n, port.currency());
  const first = name.split(" ")[0]!;
  return (
    <Dialog
      title={step === 1 ? t("o6.payoutTo", { name: first }) : t("o6.checkPayout")}
      width={460}
      onClose={onClose}
      foot={
        step === 1 ? (
          <Btn kind="primary" onClick={() => setStep(2)}>
            {t("o7.next")}
          </Btn>
        ) : (
          <>
            <Btn kind="quiet" onClick={() => setStep(1)}>
              {t("o4.back")}
            </Btn>
            <Btn
              kind="primary"
              onClick={() => {
                setProblem(null);
                pay(port, e, st, on, way, t).then(
                  () => {
                    say(t("o6.paid", { name: first }));
                    onDone();
                    onClose();
                  },
                  (err: unknown) => setProblem(err instanceof Error ? err.message : String(err)),
                );
              }}
            >
              {t("o6.recordPayoutDo")}
            </Btn>
          </>
        )
      }
    >
      {step === 1 ? (
        <>
          <p className="sub">
            {t("o6.statement")} <span className="m">{st.no}</span> · <span className="m">{money(st.amount)}</span>
          </p>
          <Field id={`${id}-w`} label={t("o6.paidWith")}>
            <select id={`${id}-w`} className="in" value={way} onChange={(ev) => setWay(ev.target.value)}>
              <option>{t("o6.outside")}</option>
              <option>{t("o6.cashOutside")}</option>
            </select>
          </Field>
          <Field id={`${id}-d`} label={t("o6.on")}>
            <input id={`${id}-d`} className="in m" type="date" value={on} max={port.today()} onChange={(ev) => setOn(ev.target.value)} />
          </Field>
        </>
      ) : (
        <p>
          {t("o6.addsLine1")} <b className="m">{money(-st.amount)}</b>. {t("o6.addsLine2")}
        </p>
      )}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}

function CorrectionDialog({ port, payee, name, onClose, onDone }: { port: StaffPort; payee: string; name: string; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [amount, setAmount] = useState("");
  const [why, setWhy] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog
      title={t("o6.correctionFor", { name })}
      width={460}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("o3.cancel")}
          </Btn>
          <Btn
            kind="primary"
            onClick={() => {
              setProblem(null);
              correct(port, payee, Number(amount.replace(",", ".")), why, t).then(
                () => {
                  say(t("o6.corrected"));
                  onDone();
                  onClose();
                },
                (err: unknown) => setProblem(err instanceof Error ? err.message : String(err)),
              );
            }}
          >
            {t("o6.addLine")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-a`} label={t("o6.amountSigned", { currency: port.currency() })}>
        <input id={`${id}-a`} className="in m" inputMode="decimal" value={amount} onChange={(ev) => setAmount(ev.target.value)} />
      </Field>
      <Field id={`${id}-y`} label={t("o6.why")}>
        <input id={`${id}-y`} className="in" maxLength={140} value={why} onChange={(ev) => setWhy(ev.target.value)} />
      </Field>
      <p className="tiny">{t("o6.correctionLine")}</p>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}
