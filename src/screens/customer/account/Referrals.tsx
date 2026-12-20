/**
 * S23 Referrals (P5 S23): the affiliate's link to share, their lines (never
 * who bought), and what is needed before the first payout.
 *
 * Served (`affiliates`, `referrals`, and with Earnings the affiliate's own
 * lines through their row, LA54, with each one's amount and payable day), and
 * their tax details on their own row (D58), asked before the first payout.
 */
import { useState } from "react";

import { Btn, Chip, Field, Mono, Note } from "../../../components/ui.tsx";
import type { ReferralsView, TaxDetails } from "../../../data/port.ts";
import { dayOf, money, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";

export interface ReferralsProps {
  zone: string;
  currency: string;
  name: string;
  view: ReferralsView;
  canTax: boolean;
  onCopy: () => void;
  onTax: () => void;
  /** The form is open (after "Add tax details"), and its save. */
  taxOpen?: boolean;
  sending?: boolean;
  onSaveTax?: (details: TaxDetails) => void;
}

/** D58: who is paid, where they pay tax, their number and address; nothing is paid out before them. */
export function TaxForm({ given, sending, onSave }: { given: TaxDetails | undefined; sending: boolean; onSave: (details: TaxDetails) => void }) {
  const { t } = useI18n();
  const [d, setD] = useState<TaxDetails>(given ?? { name: "", country: "", id: "", address: "", business: false });
  const ready = d.name.trim() !== "" && /^[A-Za-z]{2}$/.test(d.country.trim()) && d.id.trim() !== "" && d.address.trim() !== "";
  const field = (key: "name" | "country" | "id" | "address", label: string, more: { maxLength: number; autoComplete?: string }) => (
    <Field id={`tax-${key}`} label={label}>
      <input id={`tax-${key}`} className="in" value={d[key]} maxLength={more.maxLength} autoComplete={more.autoComplete} onChange={(e) => setD({ ...d, [key]: e.currentTarget.value })} />
    </Field>
  );
  return (
    <form
      className="col"
      style={{ gap: 10 }}
      aria-label={t("ref.taxTitle")}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSave(d);
      }}
    >
      <p className="tiny">{t("ref.taxWhy")}</p>
      {field("name", t("ref.taxName"), { maxLength: 140, autoComplete: "name" })}
      {field("country", t("ref.taxCountry"), { maxLength: 2, autoComplete: "country" })}
      {field("id", t("ref.taxId"), { maxLength: 40 })}
      {field("address", t("ref.taxAddress"), { maxLength: 300, autoComplete: "street-address" })}
      <label className="row" style={{ gap: 8 }}>
        <input type="checkbox" checked={d.business} onChange={(e) => setD({ ...d, business: e.currentTarget.checked })} />
        <span>{t("ref.taxBusiness")}</span>
      </label>
      <Btn kind="primary" type="submit" disabled={!ready || sending} aria-busy={sending}>
        {t("ref.taxSave")}
      </Btn>
    </form>
  );
}

export default function Referrals({ zone, currency, name, view, canTax, onCopy, onTax, taxOpen = false, sending = false, onSaveTax }: ReferralsProps) {
  const { t, locale } = useI18n();
  const day = (iso: string) => dayOf(locale, zonedDay(iso, zone));
  const showAmount = view.lines.some((l) => l.amount !== null);
  const first = name.split(" ")[0] ?? name;
  const link = (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="rf-link">
      <h2 className="h3" id="rf-link">
        {t("ref.link")}
      </h2>
      <div className="row ref-share">
        <Field id="rf-url" label={t("ref.share")}>
          <input id="rf-url" className="in m" value={view.link} readOnly onFocus={(e) => e.currentTarget.select()} />
        </Field>
        <Btn kind="primary" icon="copy" onClick={onCopy}>
          {t("ref.copy")}
        </Btn>
      </div>
      <p className="tiny">{t("ref.visitorsSee", { name: first })}</p>
    </section>
  );
  const lines = (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="rf-lines">
      <h2 className="h3" id="rf-lines">
        {t("ref.lines")}
      </h2>
      {view.lines.length === 0 ? (
        <p className="sub">{t("ref.noLines")}</p>
      ) : (
        <div className="tbl-box" style={{ border: "none" }} tabIndex={0} role="region" aria-labelledby="rf-lines">
          <table className="tbl" aria-labelledby="rf-lines">
            <thead>
              <tr>
                <th scope="col">{t("ref.date")}</th>
                <th scope="col">{t("ref.what")}</th>
                {showAmount ? <th scope="col">{t("ref.amount")}</th> : null}
                <th scope="col">
                  <span className="vh">{t("money.state")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {view.lines.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Mono>{day(l.on)}</Mono>
                  </td>
                  <th scope="row" style={{ fontWeight: 400 }}>
                    {l.own ? t("ref.own") : l.title !== null ? t("ref.sale", { title: l.title }) : t("ref.saleAny")}
                  </th>
                  {showAmount ? <td>{l.amount === null ? "" : <Mono>{money(locale, currency, l.amount)}</Mono>}</td> : null}
                  <td>{l.own ? <Chip tone="t-warn">{l.why ?? t("ref.noCommission")}</Chip> : l.payableFrom !== null ? <Chip>{t("ref.payableFrom", { day: day(l.payableFrom) })}</Chip> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="tiny">{t("ref.neverWho")}</p>
    </section>
  );
  const payout = (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="rf-payout">
      <h2 className="h3" id="rf-payout">
        {t("ref.beforePayout")}
      </h2>
      {taxOpen && onSaveTax !== undefined ? (
        <TaxForm given={view.tax} sending={sending} onSave={onSaveTax} />
      ) : view.taxGiven ? (
        <>
          <Note tone="t-pos" icon="circle-check">
            {t("ref.taxGiven")}
          </Note>
          {canTax ? (
            <Btn small className="wide" onClick={onTax}>
              {t("ref.changeTax")}
            </Btn>
          ) : null}
        </>
      ) : (
        <>
          <Note tone="t-warn" icon="receipt">
            {t("ref.taxNeeded")}
          </Note>
          {canTax ? (
            <Btn small className="wide" onClick={onTax}>
              {t("ref.addTax")}
            </Btn>
          ) : null}
        </>
      )}
      <h2 className="h3">{t("ref.statements")}</h2>
      <p className="tiny">{t("ref.firstStatement")}</p>
    </section>
  );
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">{t("ref.title")}</h1>
      <div className="money-grid">
        <div className="col" style={{ gap: 16 }}>
          {link}
          {lines}
        </div>
        {payout}
      </div>
    </div>
  );
}
