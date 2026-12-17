/**
 * Affiliates, staff side (plan 92 §4.6, D49, D58): O6's "Affiliates" card for finance and the head. Each affiliate:
 * name, link code, status, rate (their own or the school's), sales credited and refused, tax details; approve, pause,
 * resume, end; set a rate of their own. Never who bought (statements show amounts, never buyers). The rules are
 * `lib/affiliates.ts`; the money is the Earnings ledger (O6 above). No board draws it (DT18-35).
 * Map: `workplan/92-t18/7-affiliates.md`.
 */
import { useEffect, useId, useState } from "react";

import { useI18n, type T } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/messages.ts";
import { MOVES, rateProblem, stateAfter, type Affiliate, type Move } from "../../lib/affiliates.ts";
import { fmtDay } from "../../staff/format.ts";
import { Btn, Card, Chip, Dialog, Field, Mono, Note, Table, type Tone } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";

export interface AffData {
  affiliates: Row[];
  people: Row[];
  referrals: Row[];
  settings: Row | null;
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const same = (a: unknown, b: unknown) => str(a) === str(b);

export async function loadAffiliates(port: StaffPort): Promise<AffData> {
  const [affiliates, people, referrals, settings] = await Promise.all(["affiliates", "people", "referrals", "settings"].map((r) => port.rows(r)));
  return { affiliates: affiliates!, people: people!, referrals: referrals!, settings: settings![0] ?? null };
}

export interface AffLine {
  row: Row;
  name: string;
  code: string;
  state: Affiliate["state"];
  rate: number;
  ownRate: boolean;
  bought: number;
  refused: number;
  tax: string | null;
}

export const schoolRate = (d: AffData) => Number(d.settings?.["affiliate_rate"] ?? 20);

export function affiliateLines(d: AffData): AffLine[] {
  const order: Record<string, number> = { applied: 0, active: 1, paused: 2, ended: 3 };
  return d.affiliates
    .map((a) => {
      const refs = d.referrals.filter((r) => same(r["affiliate_id"], a["id"]));
      const own = a["rate"] !== null && a["rate"] !== undefined && a["rate"] !== "";
      return {
        row: a,
        name: str(d.people.find((p) => same(p["id"], a["person_id"]))?.["name"]),
        code: str(a["code"]),
        state: (str(a["state"]) || "applied") as Affiliate["state"],
        rate: own ? Number(a["rate"]) : schoolRate(d),
        ownRate: own,
        bought: refs.filter((r) => r["state"] === "bought").length,
        refused: refs.filter((r) => r["state"] === "refused").length,
        tax: a["tax_data_at"] ? str(a["tax_data_at"]) : null,
      };
    })
    .sort((a, b) => order[a.state]! - order[b.state]! || a.name.localeCompare(b.name));
}

export async function moveAffiliate(port: StaffPort, a: Row, move: Move, t: T): Promise<Row> {
  const state = (str(a["state"]) || "applied") as Affiliate["state"];
  if (!MOVES[state].includes(move)) throw new Error(t("aff.cannot"));
  return port.update("affiliates", a["id"], { state: stateAfter[move] });
}

/** A rate of their own; empty = the school's. */
export async function setRate(port: StaffPort, a: Row, v: string, t: T): Promise<Row> {
  if (rateProblem(v) !== null) throw new Error(t("aff.rateRange"));
  return port.update("affiliates", a["id"], { rate: v.trim() === "" ? null : Number(v.replace(",", ".")) });
}

const TONE: Record<Affiliate["state"], Tone> = { applied: "t-info", active: "t-pos", paused: "t-warn", ended: "t-n" };

export function AffiliatesCard({ port, d, onDone }: { port: StaffPort; d: AffData; onDone: () => void }) {
  const { t } = useI18n();
  const zone = port.zone();
  const [rating, setRating] = useState<AffLine | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const can = port.me().can("affiliates", "update");
  const on = d.settings?.["affiliates_on"] === true;
  const lines = affiliateLines(d);
  const run = (what: Promise<unknown>, words: string) => {
    setBusy(true);
    setProblem(null);
    what
      .then(() => {
        say(words);
        onDone();
      })
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  return (
    <Card title={t("aff.title")} right={<Chip tone={on ? "t-pos" : "t-n"}>{t(on ? "aff.on" : "aff.off")}</Chip>}>
      {lines.length === 0 ? (
        <p className="tiny">{t("aff.none")}</p>
      ) : (
        <Table
          label={t("aff.title")}
          cols={[t("aff.who"), t("aff.code"), t("aff.state"), t("aff.rate"), t("aff.sales"), t("aff.tax"), ""]}
          rows={lines.map((l) => [
            l.name,
            <Mono>{l.code}</Mono>,
            <Chip tone={TONE[l.state]}>{t(`aff.s.${l.state}` as MessageKey)}</Chip>,
            <span>
              <Mono>{`${l.rate}%`}</Mono> {l.ownRate ? null : <span className="tiny">{t("aff.schools")}</span>}
            </span>,
            <span>
              <Mono>{String(l.bought)}</Mono>
              {l.refused > 0 ? <span className="tiny"> · {t("aff.refusedN", { n: l.refused })}</span> : null}
            </span>,
            l.tax !== null ? <span className="tiny">{fmtDay(l.tax, zone)}</span> : <Chip tone="t-warn">{t("aff.noTax")}</Chip>,
            can ? (
              <span className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                {MOVES[l.state].map((m) => (
                  <Btn key={m} small kind={m === "end" ? "quiet" : m === "approve" ? "primary" : "plain"} disabled={busy} onClick={() => run(moveAffiliate(port, l.row, m, t), t(`aff.did.${m}` as MessageKey, { name: l.name }))}>
                    {t(`aff.m.${m}` as MessageKey)}
                  </Btn>
                ))}
                {l.state !== "ended" ? (
                  <Btn small kind="quiet" disabled={busy} onClick={() => setRating(l)}>
                    {t("aff.setRate")}
                  </Btn>
                ) : null}
              </span>
            ) : null,
          ])}
        />
      )}
      <p className="tiny">{t("aff.foot", { rate: schoolRate(d), days: Number(d.settings?.["affiliate_hold_days"] ?? 30) })}</p>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
      {rating !== null ? <RateDialog port={port} line={rating} school={schoolRate(d)} onClose={() => setRating(null)} onDone={onDone} /> : null}
    </Card>
  );
}

function RateDialog({ port, line, school, onClose, onDone }: { port: StaffPort; line: AffLine; school: number; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [v, setV] = useState(line.ownRate ? String(line.rate) : "");
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog
      title={t("aff.rateFor", { name: line.name })}
      width={420}
      onClose={onClose}
      foot={
        <Btn
          kind="primary"
          onClick={() =>
            setRate(port, line.row, v, t)
              .then(() => {
                say(t("aff.rateSaved"));
                onDone();
                onClose();
              })
              .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
          }
        >
          {t("staff.save")}
        </Btn>
      }
    >
      <Field id={`${id}-r`} label={t("aff.rateLabel")}>
        <input id={`${id}-r`} className="in m" inputMode="decimal" placeholder={String(school)} value={v} onChange={(e) => setV(e.target.value)} />
      </Field>
      <p className="tiny">{t("aff.rateHelp", { rate: school })}</p>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}

/** O6's card, loading its own rows: they are served even while the Earnings ledger waits (LA21). */
export function AffiliatesSection({ port, preload }: { port: StaffPort; preload?: AffData }) {
  const [d, setD] = useState<AffData | null>(preload ?? null);
  const load = () => void loadAffiliates(port).then(setD, () => setD(null));
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);
  if (!port.me().can("affiliates", "read") || d === null) return null;
  return <AffiliatesCard port={port} d={d} onDone={load} />;
}
