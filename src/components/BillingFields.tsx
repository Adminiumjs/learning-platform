/** The boxes of `lib/billing.ts`, for the account's Invoices tab and the Fees page: the page around them saves. */
import { useId, useMemo } from "react";

import { countries, type Billing } from "../lib/billing.ts";
import { useI18n } from "../i18n/index.tsx";
import { Check, Field } from "./ui.tsx";

export function BillingFields({ value, onChange, own }: { value: Billing; onChange: (next: Billing) => void; /** The person types their own: the browser may fill the boxes in. */ own: boolean }) {
  const { t, locale } = useI18n();
  const id = useId();
  const list = useMemo(() => countries(locale), [locale]);
  const set = (key: Exclude<keyof Billing, "business">) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  const fill = (token: string) => (own ? `billing ${token}` : "off");
  return (
    <>
      <Check id={`${id}-b`} checked={value.business} onChange={(business) => onChange({ ...value, business })} label={t(own ? "bill.business" : "bill.businessTheirs")} />
      {value.business ? (
        <Field id={`${id}-c`} label={t("bill.company")} hint={t("bill.companyHint")}>
          <input id={`${id}-c`} className="in" value={value.company} onChange={set("company")} maxLength={200} autoComplete={fill("organization")} aria-describedby={`${id}-c-h`} />
        </Field>
      ) : null}
      <Field id={`${id}-s`} label={t("bill.street")}>
        <input id={`${id}-s`} className="in" value={value.street} onChange={set("street")} maxLength={500} autoComplete={fill("street-address")} />
      </Field>
      <div className="bill-town">
        <Field id={`${id}-p`} label={t("bill.postcode")}>
          <input id={`${id}-p`} className="in" value={value.postcode} onChange={set("postcode")} maxLength={20} autoComplete={fill("postal-code")} />
        </Field>
        <Field id={`${id}-t`} label={t("bill.city")}>
          <input id={`${id}-t`} className="in" value={value.city} onChange={set("city")} maxLength={120} autoComplete={fill("address-level2")} />
        </Field>
      </div>
      <Field id={`${id}-l`} label={t("bill.country")}>
        <select id={`${id}-l`} className="in" value={value.country} onChange={set("country")} autoComplete={fill("country")}>
          <option value="">{t("bill.noCountry")}</option>
          {list.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      {value.business ? (
        <>
          <Field id={`${id}-v`} label={t("bill.taxId")}>
            <input id={`${id}-v`} className="in m" value={value.taxId} onChange={set("taxId")} maxLength={32} autoComplete="off" dir="ltr" />
          </Field>
          <Field id={`${id}-r`} label={t(own ? "bill.reference" : "bill.referenceTheirs")} hint={t("bill.referenceHint")}>
            <input id={`${id}-r`} className="in" value={value.reference} onChange={set("reference")} maxLength={100} autoComplete="off" aria-describedby={`${id}-r-h`} />
          </Field>
        </>
      ) : null}
    </>
  );
}
