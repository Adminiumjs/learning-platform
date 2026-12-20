/**
 * S23 Referrals (P5 S23): the affiliate's link to share, their lines (never
 * who bought), and what is needed before the first payout.
 *
 * Served (`affiliates`, `referrals`, and with Earnings the affiliate's own
 * lines through their row, LA54, with each one's amount and payable day). Tax
 * details wait on the affiliate's tax form (`affiliate-tax`).
 */
import { Btn, Chip, Field, Mono, Note } from "../../../components/ui.tsx";
import type { ReferralsView } from "../../../data/port.ts";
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
}

export default function Referrals({ zone, currency, name, view, canTax, onCopy, onTax }: ReferralsProps) {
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
      {view.taxGiven ? (
        <Note tone="t-pos" icon="circle-check">
          {t("ref.taxGiven")}
        </Note>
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
