/**
 * O12 Withdrawals sent by form (the office, finance, the head, the owner): what anybody typed on the page that needs no
 * sign-in. Staff find the purchase or the membership that is meant, the head takes the purchase back, finance gives the
 * money back within fourteen days, and whoever is done notes it and ticks it off. Who has the address is looked up here and never told to the sender.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Radio } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { Page } from "../../staff/Frame.tsx";
import { addDays, dayIn, fmtDate, fmtDay, fmtMoney, fmtTime } from "../../staff/format.ts";
import { ROLE_NAV } from "../../staff/nav.ts";
import { Btn, Card, Chip, Failed, Field, Loading, Mono, Note, Sheet, Table } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { goStaff, say } from "../../staff/state.ts";

/** Money back is due so many days after a withdrawal arrives. */
const DAYS = 14;

export interface NoticesData {
  notices: Row[];
  people: Row[];
  purchases: Row[];
  offers: Row[];
  members: Row[];
  plans: Row[];
}

export async function loadNotices(port: StaffPort): Promise<NoticesData> {
  const [notices, people, purchases, offers, memberships, plans] = await Promise.all(["withdrawal_notices", "people", "purchases", "offers", "memberships", "membership_plans"].map((r) => port.rows(r)));
  return { notices: notices!, people: people!, purchases: purchases!, offers: offers!, members: port.extra?.members.memberships ?? memberships!, plans: plans! };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const flat = (v: unknown) => str(v).trim().toLowerCase();
const byId = (rows: Row[], id: unknown) => rows.find((r) => str(r["id"]) === str(id));

/** The day the money is due back, on the school's calendar. */
export const dueOf = (n: Row, zone: string) => addDays(dayIn(str(n["received_at"]), zone), DAYS);

/** Those still to deal with, the longest waiting first; those dealt with, the newest first. */
export function sorted(notices: Row[]): { waiting: Row[]; dealt: Row[] } {
  const by = (a: Row, b: Row) => str(a["received_at"]).localeCompare(str(b["received_at"]));
  return { waiting: notices.filter((n) => n["checked"] !== true).sort(by), dealt: notices.filter((n) => n["checked"] === true).sort((a, b) => by(b, a)) };
}

/** Who has the address, and what of theirs it may be about; with them the purchase whose number was typed, whoever bought it. */
export function meant(d: NoticesData, n: Row): { person: Row | null; purchases: Row[]; memberships: Row[] } {
  const person = d.people.find((p) => flat(p["email"]) !== "" && flat(p["email"]) === flat(n["email"])) ?? null;
  const words = flat(n["order_ref"]);
  const theirs = (row: Row, column: string) => person !== null && str(row[column]) === str(person["id"]);
  return {
    person,
    purchases: d.purchases.filter((p) => p["state"] !== "waiting" && (theirs(p, "buyer_id") || (flat(p["ref"]) !== "" && words.includes(flat(p["ref"]))))),
    memberships: d.members.filter((m) => theirs(m, "person_id")),
  };
}

/** What goes back for a purchase: its price, or in parts what is paid so far, less what the school keeps (`money.ts`). */
export function owed(p: Row): { back: number; kept: number } {
  const n = (column: string) => Number(p[column] ?? 0);
  const paid = p["state"] === "part_paid" && n("paid") > 0 ? n("paid") : n("price");
  const kept = Math.min(paid, n("kept"));
  return { back: Math.round((paid - kept) * 100) / 100, kept };
}

/**
 * Whose purchase is withdrawn loses a course, so Adminium asks for both rights: to write purchases, and to enrol (LA1,
 * D43). The head and the owner have both; finance gives the money back, the office enrols.
 */
export const mayTakeBack = (port: StaffPort): boolean => {
  const { role } = port.me();
  return (role === "head" || role === "owner") && port.me().can("purchases", "update");
};

/** The purchase the notice means is withdrawn: its course closes. The link is kept first, so the two are never apart. */
export async function takeBack(port: StaffPort, notice: Row, purchase: Row): Promise<void> {
  await port.update("withdrawal_notices", notice["id"], { order_id: purchase["id"] });
  await port.update("purchases", purchase["id"], { state: "withdrawn" });
}

export async function finish(port: StaffPort, notice: Row, note: string, purchase: Row | null): Promise<void> {
  await port.update("withdrawal_notices", notice["id"], { checked: true, staff_note: note.trim() === "" ? null : note.trim(), ...(purchase === null ? {} : { order_id: purchase["id"] }) });
}

export default function Notices({ port, preload, open: startOpen = null }: ScreenProps & { preload?: NoticesData; open?: string | null }) {
  const { t } = useI18n();
  const [d, setD] = useState<NoticesData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(startOpen);
  const load = () => {
    setError(null);
    loadNotices(port)
      .then(setD)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);
  const title = t("o12.title");
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;
  const zone = port.zone();
  const { waiting, dealt } = sorted(d.notices);
  const late = (n: Row) => dueOf(n, zone) < port.today();
  const row = (n: Row, isWaiting: boolean) => [
    <button type="button" className="linklike" onClick={() => setOpen(str(n["id"]))}>
      <b>{str(n["name"])}</b>
    </button>,
    str(n["order_ref"]),
    <span className="m">{fmtDay(str(n["received_at"]), zone)}</span>,
    isWaiting ? (
      <Chip tone={late(n) ? "t-danger" : "t-warn"}>
        <span className="m">{fmtDay(dueOf(n, zone), zone)}</span>
      </Chip>
    ) : (
      <Chip tone="t-pos" icon="check">
        {t("o12.done")}
      </Chip>
    ),
  ];
  const opened = open === null ? undefined : byId(d.notices, open);
  return (
    <Page title={title} sub={t("o12.sub")}>
      <Card title={t("o12.waiting")}>
        {waiting.length === 0 ? <p className="tiny">{t("o12.none")}</p> : <Table label={t("o12.waiting")} cols={[t("o12.name"), t("o12.words"), t("o12.received"), t("o12.moneyBy")]} rowKey={(i) => str(waiting[i]!["id"])} rows={waiting.map((n) => row(n, true))} />}
      </Card>
      {dealt.length > 0 ? (
        <Card title={t("o12.dealt")}>
          <Table label={t("o12.dealt")} cols={[t("o12.name"), t("o12.words"), t("o12.received"), t("o12.state")]} rowKey={(i) => str(dealt[i]!["id"])} rows={dealt.map((n) => row(n, false))} />
        </Card>
      ) : null}
      {opened !== undefined ? <NoticeSheet key={str(opened["id"])} port={port} d={d} n={opened} onClose={() => setOpen(null)} onSaved={load} /> : null}
    </Page>
  );
}

function NoticeSheet({ port, d, n, onClose, onSaved }: { port: StaffPort; d: NoticesData; n: Row; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const zone = port.zone();
  const me = port.me();
  const { person, purchases, memberships } = meant(d, n);
  const [picked, setPicked] = useState<string | null>(n["order_id"] == null ? null : `purchase:${str(n["order_id"])}`);
  const [note, setNote] = useState(str(n["staff_note"]));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const done = n["checked"] === true;
  // One linked before stays in the list, whatever the address is.
  const linked = n["order_id"] == null ? undefined : byId(d.purchases, n["order_id"]);
  const list = linked === undefined || purchases.includes(linked) ? purchases : [linked, ...purchases];
  const purchase = list.find((p) => picked === `purchase:${str(p["id"])}`) ?? null;
  const membership = memberships.find((m) => picked === `member:${str(m["id"])}`) ?? null;
  const titleOf = (p: Row) => str(p["offer_title"]) || str(byId(d.offers, p["offer_id"])?.["title"]);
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
  const money = (v: number) => fmtMoney(v, port.currency());
  const facts: [string, React.ReactNode][] = [
    [t("o12.name"), <bdi key="n">{str(n["name"])}</bdi>],
    [t("o12.words"), <bdi key="w">{[str(n["order_ref"]), str(n["which"])].filter((x) => x !== "").join(" · ")}</bdi>],
    [t("o12.email"), <bdi key="e" dir="ltr">{str(n["email"])}</bdi>],
    [t("o12.received"), <Mono key="r">{`${fmtDate(str(n["received_at"]), zone)}, ${fmtTime(str(n["received_at"]), zone)}`}</Mono>],
    [t("o12.moneyBy"), <Mono key="b">{fmtDate(dueOf(n, zone), zone)}</Mono>],
  ];
  const membershipsHere = me.role !== null && (ROLE_NAV[me.role].money === "*" || ROLE_NAV[me.role].money?.includes("memberships") === true);
  return (
    <Sheet
      title={
        <>
          {t("o12.one")} <Mono>{str(n["number"])}</Mono>
        </>
      }
      width={520}
      onClose={onClose}
      foot={
        done ? undefined : (
          <>
            <Btn kind="quiet" onClick={onClose}>
              {t("staff.cancel")}
            </Btn>
            <Btn
              kind="primary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await finish(port, n, note, purchase);
                  say(t("o12.finished"));
                  onSaved();
                  onClose();
                })
              }
            >
              {t("o12.finish")}
            </Btn>
          </>
        )
      }
    >
      <dl className="check-dl">
        {facts.map(([label, value]) => (
          <div key={label} style={{ display: "contents" }}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {person === null ? (
        <Note tone="t-warn" icon="circle-alert">
          {t("o12.unknown")}
        </Note>
      ) : (
        <p>{t("o12.isWho", { name: str(person["name"]) })}</p>
      )}
      {list.length + memberships.length > 0 ? (
        <fieldset className="leave-set" disabled={done}>
          <legend className="lbl">{t("o12.which")}</legend>
          {list.map((p) => {
            const buyer = person !== null && str(p["buyer_id"]) === str(person["id"]) ? "" : str(byId(d.people, p["buyer_id"])?.["name"]);
            return (
              <Radio
                key={`p${str(p["id"])}`}
                name={`${id}-which`}
                checked={picked === `purchase:${str(p["id"])}`}
                onChange={() => setPicked(`purchase:${str(p["id"])}`)}
                label={`${titleOf(p)} · ${money(Number(p["price"] ?? 0))}`}
                sub={[str(p["ref"]), t("o12.bought", { when: fmtDate(str(p["paid_at"] ?? p["created_at"]), zone) }), buyer].filter((x) => x !== "").join(" · ")}
              />
            );
          })}
          {memberships.map((m) => (
            <Radio
              key={`m${str(m["id"])}`}
              name={`${id}-which`}
              checked={picked === `member:${str(m["id"])}`}
              onChange={() => setPicked(`member:${str(m["id"])}`)}
              label={str(byId(d.plans, m["plan_id"])?.["name"])}
              sub={m["joined_at"] == null ? undefined : t("o12.joined", { when: fmtDate(str(m["joined_at"]), zone) })}
            />
          ))}
        </fieldset>
      ) : person !== null ? (
        <p className="tiny">{t("o12.nothing")}</p>
      ) : null}
      {purchase !== null ? (
        <section className="s-card">
          {Number(purchase["no_right"] ?? 0) === 1 ? <p>{t("o12.noRight")}</p> : <p>{t(owed(purchase).kept > 0 ? "o12.backKept" : "o12.back", { amount: money(owed(purchase).back), kept: money(owed(purchase).kept) })}</p>}
          {purchase["state"] === "withdrawn" ? (
            <p className="tiny">{t("o12.isTaken")}</p>
          ) : done || !["paid", "part_paid"].includes(str(purchase["state"])) ? null : mayTakeBack(port) ? (
            <Btn
              small
              icon="undo-2"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await takeBack(port, n, purchase);
                  say(t("o12.taken"));
                  onSaved();
                })
              }
            >
              {t("o12.take")}
            </Btn>
          ) : (
            <p className="tiny">{t("o12.headTakes")}</p>
          )}
          <p className="tiny">{t("o12.refund")}</p>
        </section>
      ) : null}
      {membership !== null ? (
        <section className="s-card">
          <p>{t(membershipsHere ? "o12.member" : "o12.memberFinance")}</p>
          {membershipsHere ? (
            <Btn small onClick={() => goStaff("memberships")}>
              {t("o12.openMemberships")}
            </Btn>
          ) : null}
        </section>
      ) : null}
      <Field id={`${id}-note`} label={t("o12.note")} hint={t("o12.noteHint")}>
        <textarea id={`${id}-note`} className="in" style={{ minHeight: 70 }} maxLength={500} readOnly={done} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Sheet>
  );
}
