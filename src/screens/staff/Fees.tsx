/**
 * O5 Fees (the school; finance and the head; comp P5 O5, `designs/plan-92/build/p5.mjs:72–80`). A class's term
 * invoices, an outside payment recorded against one, the pause-access switch (D38), a credit note on a refund
 * (CR-INV-1) and a B2B invoice with reverse charge (CR-INV-2). On the sample they are the comps' (`extra.invoices`),
 * the payment a `payments` row. On live they are the Fees part's tables on the Invoices add-on's `invoice@4` shape
 * (`staff/fees.ts`): the sent invoices and the credit notes, and a payment recorded as a row of the invoice's payments,
 * which lowers its balance; without Invoices the part is off and the screen says so. Map: `workplan/92-t16/12-o5.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { BillingFields } from "../../components/BillingFields.tsx";
import { Check } from "../../components/ui.tsx";
import { useI18n, type T } from "../../i18n/index.tsx";
import { Page, Picker } from "../../staff/Frame.tsx";
import { fmtDay, fmtMoney } from "../../staff/format.ts";
import { Btn, Card, Chip, Dialog, Field, Loading, Note, NotYet, Table } from "../../staff/parts.tsx";
import type { HeldReason, SampleExtra, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";
import { billInstead, filePayment, loadFees, moved, oneAtATime, pauseFees, pressSend, sendAgain, stuck, type Draft, type FailedMail, type FeesBlock } from "../../staff/fees.ts";

type Invoice = SampleExtra["invoices"][number];
export type Way = "bank" | "cash" | "other";
const WAY_KEY = { bank: "o5.way.bank", cash: "o5.way.cash", other: "o5.way.other" } as const;

/** Term fees by what they charge ("Teen B1 · Term 1 fee"); a company's seats are B2B, shown on their own. */
export function feeGroups(invoices: Invoice[]): { what: string; invoices: Invoice[] }[] {
  const out = new Map<string, Invoice[]>();
  for (const i of invoices.filter((x) => x.seats === null)) out.set(i.what, [...(out.get(i.what) ?? []), i]);
  return [...out].map(([what, list]) => ({ what, invoices: list }));
}
export const totals = (list: Invoice[]) => ({ n: list.length, amount: Math.round(list.reduce((a, i) => a + i.amount, 0) * 100) / 100, paid: list.filter((i) => i.state === "paid").length, due: list.filter((i) => i.state === "due").length });

/**
 * An outside payment against an invoice: a `payments` row (bank transfer, cash or other, on a day up to today), then
 * the invoice marked paid. The second half is the Invoices add-on's; on the sample it changes the drawn invoice.
 */
export async function recordPayment(port: StaffPort, inv: Invoice, way: Way, on: string, t: T): Promise<void> {
  if (inv.state === "paid") throw new Error(t("o5.alreadyPaid", { no: inv.no }));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || on > port.today()) throw new Error(t("o6.payDay"));
  // Live: the invoice's own payments (the Invoices shape); the balance falls as it is written.
  const key = (inv as Invoice & { key?: string }).key;
  if (port.source !== "sample" && key !== undefined) {
    await filePayment(port, key, inv.amount, way, on);
    Object.assign(inv, { state: "paid", paid: on, way: t("o5.recordedWay", { way: t(WAY_KEY[way]).toLowerCase() }), recordedBy: port.me().id });
    return;
  }
  const invoices = port.extra?.invoices;
  if (invoices === undefined) throw new Error(t("o5.addOn"));
  await port.create("payments", { amount: inv.amount, currency: port.currency(), method: way, paid_at: `${on}T12:00:00.000Z` });
  Object.assign(inv, { state: "paid", paid: on, way: t("o5.recordedWay", { way: t(WAY_KEY[way]).toLowerCase() }), recordedBy: port.me().id });
}

export default function Fees({ port, record: startRecord = null }: ScreenProps & { record?: string | null }) {
  const { t, locale } = useI18n();
  const id = useId();
  const [, setTick] = useState(0);
  const [recording, setRecording] = useState<string | null>(startRecord);
  const [more, setMore] = useState(false);
  const [sendingKey, setSending] = useState<string | null>(null);
  // The sample's block at once; the Fees tables on live (null while the Fees part is off), read again after a write.
  const [live, setLive] = useState<FeesBlock | null | undefined>(port.source === "sample" ? null : undefined);
  const [reads, setReads] = useState(0);
  useEffect(() => {
    if (port.source === "sample") return;
    let gone = false;
    loadFees(port).then(
      (block) => !gone && setLive(block),
      () => !gone && setLive(null),
    );
    return () => {
      gone = true;
    };
  }, [port, reads]);
  const extra = port.source === "sample" ? port.extra : live === undefined ? undefined : live === null ? null : ({ ...port.extra, ...live } as NonNullable<typeof port.extra>);
  const title = t("staffnav.fees");
  if (extra === undefined)
    return (
      <Page title={title}>
        <Loading />
      </Page>
    );
  if (extra === null)
    return (
      <Page title={title}>
        <Card>
          <NotYet what={t("o5.addOn")} />
        </Card>
      </Page>
    );

  const zone = port.zone();
  const money = (n: number, currency?: string | null) => <span className="m">{fmtMoney(n, currency ?? port.currency())}</span>;
  const me = port.me();
  // On live a payment is a row of the invoice's payments (the Invoices shape); on the sample a `payments` row.
  const canRecord = port.source === "sample" ? me.can("payments", "create") : me.can("fee_invoice_payments", "create");
  const groups = feeGroups(extra.invoices);
  const term = groups[0]?.what.split(" · ")[1]?.replace(/ fee$/, "") ?? "";
  const picker = <Picker label={t("o8.term")} value="t" options={[{ key: "t", label: `2026/27 · ${term}` }]} onPick={() => undefined} />;

  const lists = groups.map((g) => {
    const s = totals(g.invoices);
    const shown = more ? g.invoices : g.invoices.slice(0, 6);
    return (
      <Card key={g.what} title={t("o5.groupTitle", { what: g.what.replace(/ · /, " ").replace(/ fee$/, ""), n: s.n, amount: fmtMoney(s.amount, port.currency()), paid: s.paid, due: s.due })}>
        <Table
          label={t("o5.invoices")}
          cols={[t("o5.invoice"), t("o7.student"), t("o6.amount"), t("o5.state"), ""]}
          rowKey={(i) => shown[i]!.no}
          rows={shown.map((i) => [
            <PaperNo port={port} paper={i} locale={locale} />,
            i.student ?? i.to,
            money(i.amount, i.currency),
            i.state === "paid" ? <Chip tone="t-pos">{t("o5.paid")}</Chip> : <Chip tone="t-warn">{t("o5.dueOn", { day: i.due === null ? "—" : fmtDay(i.due, zone) })}</Chip>,
            i.state === "due" && canRecord ? (
              <Btn small onClick={() => setRecording(i.no)}>
                {t("o5.record")}
              </Btn>
            ) : (
              ""
            ),
          ])}
        />
        {g.invoices.length > 6 && !more ? (
          <p className="tiny">
            <button type="button" className="linklike" style={{ font: "inherit" }} onClick={() => setMore(true)}>
              {t("o5.andMore", { n: g.invoices.length - 6 })}
            </button>
          </p>
        ) : null}
        <Check
          id={`${id}-pause`}
          checked={port.source === "sample" ? extra.pauseOverdue : g.invoices.length > 0 && g.invoices.every((i) => (i as { pause?: boolean }).pause === true)}
          onChange={(on) => {
            if (port.source !== "sample") {
              // Live: each of the fee's invoices (D38); the student's place pauses past the due day while one is unpaid.
              const keys = g.invoices.map((i) => (i as { key?: string }).key).filter((k): k is string => k !== undefined);
              pauseFees(port, keys, on).then(
                () => {
                  setReads((n) => n + 1);
                  say(on ? t("o5.pauseOn") : t("o5.pauseOff"));
                },
                (e: unknown) => say(e instanceof Error ? e.message : String(e)),
              );
              return;
            }
            extra.pauseOverdue = on;
            setTick((n) => n + 1);
            say(on ? t("o5.pauseOn") : t("o5.pauseOff"));
          }}
          label={t("o5.pause")}
          sub={t("o5.pauseHint")}
        />
      </Card>
    );
  });

  const cn = extra.creditNotes[0];
  const cnInvoice = cn === undefined ? undefined : extra.invoices.find((i) => i.no === cn.invoice);
  const b2b = extra.invoices.find((i) => i.reverseCharge);
  const staffName = (sid: string | null) => (sid === null ? "" : sid === me.id ? me.name.split(" ")[0]! : sid.charAt(0).toUpperCase() + sid.slice(1));
  const side = (
    <div className="col" style={{ gap: 16 }}>
      {cn !== undefined ? (
        <Card title={t("o5.creditNote")} right={<PaperNo port={port} paper={cn} credit locale={locale} />}>
          <p>
            {t("o5.for")} <span className="m">{cn.invoice}</span> · {cnInvoice?.student ?? cnInvoice?.to ?? ""} · <b className="m">{fmtMoney(cn.amount, cn.currency ?? port.currency())}</b>
          </p>
          <p className="tiny">{cn.why}</p>
          <Note icon="file-text">{t("o5.stayPaid")}</Note>
        </Card>
      ) : null}
      {b2b !== undefined ? (
        <Card title={t("o5.b2b")} right={<span className="m">{b2b.no}</span>}>
          <p>
            <b>{b2b.to}</b>
            {b2b.place !== null ? ` · ${b2b.place}` : ""}
            {b2b.vatNo !== null ? (
              <>
                {" "}
                · {t("o5.vat")} <span className="m">{b2b.vatNo}</span>
              </>
            ) : null}
          </p>
          <p>
            {b2b.seats !== null ? (
              <>
                <span className="m">{b2b.seats}</span> {t("o5.seatsTimes")} <span className="m">{fmtMoney(b2b.perSeat ?? 0, b2b.currency ?? port.currency())}</span> {t("o5.netEquals")}{" "}
              </>
            ) : null}
            <b className="m">{fmtMoney(b2b.amount, b2b.currency ?? port.currency())}</b>
          </p>
          <p className="tiny">{t("o5.reverseCharge")}</p>
          {b2b.state === "paid" ? <Chip tone="t-pos">{b2b.recordedBy !== null ? t("o5.paidBy", { name: staffName(b2b.recordedBy) }) : t("o5.paid")}</Chip> : <Chip tone="t-warn">{t("o5.due")}</Chip>}
        </Card>
      ) : null}
    </div>
  );

  const inv = recording === null ? undefined : extra.invoices.find((i) => i.no === recording);
  const drafts = port.source === "sample" ? [] : (live?.drafts ?? []);
  const failed = port.source === "sample" ? [] : (live?.failed ?? []);
  const sending = drafts.find((d) => d.key === sendingKey);
  return (
    <Page title={title} picker={picker}>
      {failed.length > 0 ? <FailedMails port={port} mails={failed} onDone={() => setReads((n) => n + 1)} /> : null}
      {drafts.length > 0 ? (
        <Card title={t("o5.drafts", { n: drafts.length })}>
          <Table
            label={t("o5.draftsLabel")}
            cols={[t("o5.for"), t("o5.billedTo"), t("o6.amount"), ""]}
            rowKey={(i) => drafts[i]!.key}
            rows={drafts.map((d) => [
              d.what === "" ? "—" : d.what,
              d.billing.company === "" ? d.to : `${d.billing.company} · ${d.to}`,
              money(d.amount, d.currency),
              me.can("fee_invoices", "update") ? (
                <Btn small onClick={() => setSending(d.key)}>
                  {t("o5.checkAndSend")}
                </Btn>
              ) : (
                ""
              ),
            ])}
          />
        </Card>
      ) : null}
      <div className="s-cols r15">
        <div className="col" style={{ gap: 16 }}>
          {lists.length === 0 ? <Note>{t("o5.none")}</Note> : lists}
        </div>
        {side}
      </div>
      {sending !== undefined ? <SendDialog key={`${sending.key}-${sending.personId ?? ""}`} port={port} draft={sending} adults={live?.adults ?? []} onClose={() => setSending(null)} onDone={() => setReads((n) => n + 1)} /> : null}
      {inv !== undefined ? <RecordDialog port={port} inv={inv} onClose={() => setRecording(null)} onDone={() => (port.source === "sample" ? setTick((n) => n + 1) : setReads((n) => n + 1))} /> : null}
    </Page>
  );
}

/** A reason in the page's language, else its near one, else English. */
const reasonText = (reason: HeldReason, locale: string): string =>
  reason.text[locale] ?? Object.entries(reason.text).find(([tag]) => tag.split("-")[0] === locale.split("-")[0])?.[1] ?? reason.text["en-US"] ?? reason.code;

/**
 * A draft on its way out: whom it is made out to, then what it still lacks, asked of Adminium before it goes, because a
 * sent invoice is locked. Nothing lacking, it goes in the same press. One to a minor bills a parent instead, or takes a
 * second press.
 */
export function SendDialog({ port, draft, adults, onClose, onDone }: { port: StaffPort; draft: Draft; adults: FeesBlock["adults"]; onClose: () => void; onDone: () => void }) {
  const { t, locale } = useI18n();
  const id = useId();
  const [billing, setBilling] = useState(draft.billing);
  const [about, setAbout] = useState(draft.about);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [lacks, setLacks] = useState<HeldReason[]>([]);
  // Worth a look, and no more: pressing Send once more sends it as it is.
  const [hints, setHints] = useState<HeldReason[]>([]);
  const [minorSeen, setMinorSeen] = useState(false);
  const guardians = adults.filter((a) => draft.personId !== null && a.guardianOf.includes(draft.personId));
  const others = adults.filter((a) => !guardians.includes(a));
  const [instead, setInstead] = useState(guardians.length === 1 ? guardians[0]!.id : "");
  // Adminium refuses these two as well; said here first, in plain words.
  const empty = draft.lines === 0 || draft.amount <= 0 ? t("o5.sendEmpty") : draft.personId === null ? t("o5.sendNobody") : null;
  const backwards = about.from !== "" && about.to !== "" && about.to < about.from;
  const [alone] = useState(oneAtATime);
  const press = (run: () => Promise<void>) =>
    alone(async () => {
      setBusy(true);
      setProblem(null);
      setLacks([]);
      try {
        await run();
      } catch (e: unknown) {
        setProblem(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    });
  const bill = () =>
    press(async () => {
      await billInstead(port, draft, instead);
      // The window opens anew with the other person's details, once the page has read them.
      onDone();
    });
  const send = () =>
    press(async () => {
      const outcome = await pressSend(port, draft, billing, about, { hints, minor: minorSeen });
      if (!outcome.sent && outcome.changed === true) {
        // The page reads it again: the window opens anew for whom it bills now, or closes where it is no draft any more.
        say(t("o5.changed"));
        onDone();
        return;
      }
      if (!outcome.sent) {
        setMinorSeen(outcome.minor);
        setLacks(outcome.lacks);
        setHints(outcome.hints);
        return;
      }
      say(t(draft.minor ? "o5.sentByHand" : "o5.sentOut"));
      onDone();
      onClose();
    });
  return (
    <Dialog
      title={t("o5.sendTitle")}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("o3.cancel")}
          </Btn>
          <Btn kind="primary" disabled={busy || empty !== null || backwards} onClick={() => void send()}>
            {t("o5.sendNow")}
          </Btn>
        </>
      }
    >
      <p className="sub">
        {draft.to}
        {draft.what === "" ? "" : ` · ${draft.what}`} · <b className="m">{fmtMoney(draft.amount, draft.currency ?? port.currency())}</b>
      </p>
      {empty !== null ? <Note tone="t-warn">{empty}</Note> : null}
      {draft.minor ? (
        <Note tone="t-warn" icon="circle-alert">
          <p>{t("o5.minor", { name: draft.to })}</p>
          <Field id={`${id}-m`} label={t("o5.billInstead")}>
            <select id={`${id}-m`} className="in" value={instead} onChange={(e) => setInstead(e.target.value)}>
              <option value="">{t("o5.choosePerson")}</option>
              {guardians.length > 0 ? (
                <optgroup label={t("o5.guardians")}>
                  {guardians.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              <optgroup label={t("o5.otherPeople")}>
                {others.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
          <div className="row">
            <Btn small disabled={busy || instead === ""} onClick={() => void bill()}>
              {t("o5.billThem")}
            </Btn>
          </div>
          {minorSeen ? <p role="status">{t("o5.minorAgain", { name: draft.to })}</p> : null}
        </Note>
      ) : null}
      <BillingFields value={billing} onChange={setBilling} own={false} />
      <Field id={`${id}-o`} label={t("o5.orderNumber")}>
        <input id={`${id}-o`} className="in" value={about.order} onChange={(e) => setAbout({ ...about, order: e.target.value })} maxLength={100} autoComplete="off" />
      </Field>
      <div className="bill-town even">
        <Field id={`${id}-f`} label={t("o5.serviceFrom")}>
          <input id={`${id}-f`} className="in m" type="date" value={about.from} onChange={(e) => setAbout({ ...about, from: e.target.value })} />
        </Field>
        <Field id={`${id}-u`} label={t("o5.serviceTo")} {...(backwards ? { hint: t("o5.serviceBackwards") } : {})}>
          <input id={`${id}-u`} className="in m" type="date" value={about.to} min={about.from} onChange={(e) => setAbout({ ...about, to: e.target.value })} {...(backwards ? { "aria-invalid": true, "aria-describedby": `${id}-u-h` } : {})} />
        </Field>
      </div>
      <p className="tiny">{t("o5.sendHint")}</p>
      {lacks.length > 0 ? (
        <Note tone="t-warn" icon="circle-alert">
          <p>{t("o5.sendLacks")}</p>
          <ul>
            {lacks.map((r) => (
              <li key={r.code}>{reasonText(r, locale)}</li>
            ))}
          </ul>
        </Note>
      ) : null}
      {hints.length > 0 ? (
        <Note tone="t-warn" icon="info">
          {lacks.length === 0 ? <p>{t("o5.sendHints")}</p> : null}
          <ul>
            {hints.map((r) => (
              <li key={r.code}>{reasonText(r, locale)}</li>
            ))}
          </ul>
        </Note>
      ) : null}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}

/** The number of an invoice or a credit note: on live it opens the printed paper in a tab of its own. */
function PaperNo({ port, paper, credit = false, locale }: { port: StaffPort; paper: { key?: string; no: string }; credit?: boolean; locale: string }) {
  const { t } = useI18n();
  const { key, no } = paper;
  if (key === undefined) return <span className="m">{no}</span>;
  return (
    <button
      type="button"
      className="link m"
      aria-label={t(credit ? "o5.openCreditNo" : "o5.openNo", { no })}
      onClick={() => {
        // The tab opens on the press, so no pop-up blocker stops it; the address follows once Adminium has drawn it.
        const tab = window.open("about:blank", "_blank");
        if (tab !== null) tab.opener = null;
        port.invoicePaper(key, locale, credit).then(
          (url) => {
            if (url === null) tab?.close();
            else if (tab === null) location.assign(url);
            else tab.location.replace(url);
          },
          () => {
            tab?.close();
            say(t("o5.notOpened"));
          },
        );
      }}
    >
      {no}
    </button>
  );
}

/** The invoices' e-mails that did not go out: why, to whom, and "Send again" for whoever may (finance and the head). */
function FailedMails({ port, mails, onDone }: { port: StaffPort; mails: FailedMail[]; onDone: () => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const may = port.me().can("outbox", "update");
  return (
    <Card title={t("o5.mailsFailed", { n: mails.length })}>
      <p className="tiny">{t("o5.mailHint")}</p>
      <ul className="col" style={{ gap: 12, listStyle: "none", margin: 0, padding: 0 }}>
        {mails.map((m) => {
          const stays = stuck(m);
          return (
            <li key={m.id} className="row wrap" style={{ gap: 10 }}>
              <div className="grow">
                <p>
                  <b className="m">{m.invoice}</b> {m.paid ? <Chip tone="t-pos">{t("o5.paid")}</Chip> : null}
                </p>
                <p>{t(m.receipt ? "o5.mailReceipt" : m.reminder ? "o5.mailReminder" : "o5.mailInvoice", { to: m.to ?? "—" })}</p>
                {m.why !== null ? (
                  <p className="tiny" dir="auto">
                    {t("o5.mailWhy", { why: m.why })}
                  </p>
                ) : null}
                {m.minor ? <p className="tiny">{t("o5.mailMinor")}</p> : moved(m) ? <p className="tiny">{t(stays ? "o5.mailStuck" : "o5.mailNow", { to: m.now ?? "" })}</p> : null}
              </div>
              {may && !stays ? (
                <Btn
                  small
                  aria-label={t("o5.sendAgainNo", { no: m.invoice })}
                  disabled={busy !== null}
                  onClick={() => {
                    setBusy(m.id);
                    sendAgain(port, m)
                      .then(
                        () => {
                          say(t("o5.goesAgain"));
                          onDone();
                        },
                        (e: unknown) => say(e instanceof Error ? e.message : String(e)),
                      )
                      .finally(() => setBusy(null));
                  }}
                >
                  {t("o5.sendAgain")}
                </Btn>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function RecordDialog({ port, inv, onClose, onDone }: { port: StaffPort; inv: Invoice; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [way, setWay] = useState<Way>("bank");
  const [on, setOn] = useState(port.today());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog
      title={t("o5.recordFor", { no: inv.no })}
      width={460}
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
              recordPayment(port, inv, way, on, t)
                .then(() => {
                  say(t("o5.recorded", { no: inv.no }));
                  onDone();
                  onClose();
                })
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("o5.record")}
          </Btn>
        </>
      }
    >
      <p className="sub">
        {inv.student ?? inv.to} · <b className="m">{fmtMoney(inv.amount, inv.currency ?? port.currency())}</b>
      </p>
      <Field id={`${id}-w`} label={t("o6.paidWith")}>
        <select id={`${id}-w`} className="in" value={way} onChange={(e) => setWay(e.target.value as Way)}>
          {(["bank", "cash", "other"] as const).map((w) => (
            <option key={w} value={w}>
              {t(WAY_KEY[w])}
            </option>
          ))}
        </select>
      </Field>
      <Field id={`${id}-d`} label={t("o6.on")}>
        <input id={`${id}-d`} className="in m" type="date" value={on} max={port.today()} onChange={(e) => setOn(e.target.value)} />
      </Field>
      <p className="tiny">{t("o5.outside")}</p>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}
