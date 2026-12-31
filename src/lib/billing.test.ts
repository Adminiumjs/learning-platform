import { describe, expect, it } from "vitest";

import { billingOf, billingRow, countries } from "./billing.ts";

describe("whom invoices are made out to", () => {
  const typed = { business: true, company: " Harbour GmbH ", street: "Kai 1", postcode: "20457", city: "Hamburg", country: "DE", taxId: "DE1", reference: "R-7" };
  it("reads and writes the person's own columns, an empty box as nothing", () => {
    expect(billingRow(typed)).toEqual({ bill_business: true, bill_company: "Harbour GmbH", bill_street: "Kai 1", bill_postcode: "20457", bill_city: "Hamburg", bill_country: "DE", bill_tax_id: "DE1", bill_reference: "R-7" });
    expect(billingOf({ ...billingRow(typed), bill_business: 1 })).toEqual({ ...typed, company: "Harbour GmbH" });
    expect(billingOf({})).toEqual({ business: false, company: "", street: "", postcode: "", city: "", country: "", taxId: "", reference: "" });
  });
  it("keeps nothing of a business for who buys privately, and keeps their address", () => {
    expect(billingRow({ ...typed, business: false })).toMatchObject({ bill_business: false, bill_company: null, bill_tax_id: null, bill_reference: null, bill_street: "Kai 1", bill_country: "DE" });
  });
  it("lists every country once, named and sorted in the page's language", () => {
    const de = countries("de-DE");
    expect(de).toHaveLength(249);
    expect(new Set(de.map((c) => c.code)).size).toBe(249);
    expect(de.find((c) => c.code === "DE")?.name).toBe("Deutschland");
    expect(de.findIndex((c) => c.name === "Ägypten")).toBeLessThan(de.findIndex((c) => c.name === "Belgien"));
  });
});
