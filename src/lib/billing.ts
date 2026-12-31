/**
 * Who a person's invoices are made out to: the columns of `people` (`bill_*`), as the account's form and the Fees page
 * read and write them. A person buys privately unless they say they buy as a business; only a business has a company, a
 * VAT ID and a reference.
 */
export interface Billing {
  business: boolean;
  company: string;
  street: string;
  postcode: string;
  city: string;
  /** Two letters, or nothing. */
  country: string;
  taxId: string;
  reference: string;
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export const billingOf = (person: Row): Billing => ({
  business: person["bill_business"] === true || person["bill_business"] === 1,
  company: str(person["bill_company"]),
  street: str(person["bill_street"]),
  postcode: str(person["bill_postcode"]),
  city: str(person["bill_city"]),
  country: str(person["bill_country"]),
  taxId: str(person["bill_tax_id"]),
  reference: str(person["bill_reference"]),
});

/** As written to the person: trimmed, an empty box as nothing, and nothing of a business for who buys privately. */
export function billingRow(b: Billing): Row {
  const or = (v: string) => (v.trim() === "" ? null : v.trim());
  const ofBusiness = (v: string) => (b.business ? or(v) : null);
  return {
    bill_business: b.business,
    bill_company: ofBusiness(b.company),
    bill_street: or(b.street),
    bill_postcode: or(b.postcode),
    bill_city: or(b.city),
    bill_country: or(b.country),
    bill_tax_id: ofBusiness(b.taxId),
    bill_reference: ofBusiness(b.reference),
  };
}

/** Every country and territory of ISO 3166-1, for the list; its name comes from the browser, in the page's language. */
const COUNTRIES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );

export function countries(locale: string): { code: string; name: string }[] {
  const names = new Intl.DisplayNames([locale, "en"], { type: "region" });
  const order = new Intl.Collator([locale, "en"]);
  return COUNTRIES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => order.compare(a.name, b.name));
}
