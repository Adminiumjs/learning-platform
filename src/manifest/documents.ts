/**
 * What the Invoices add-on prints for the Fees part: the invoice that goes with the `invoice-sent` mail, a credit note,
 * and the cancellation of an invoice declared void.
 *
 * Its lines, amounts, dates and tax are read from the shape the table is built on (`invoices/invoice@4`). Who is billed
 * is the app's to say, as only the app knows its people: without the name the invoice is not drawn, and its mail fails.
 * Whose it is follows from the entry `my_invoices` (`public.ts`), which hands the paper to the person in `buyer_id` and
 * to nobody else. The name is the one the invoice keeps (`billed_to`): the
 * company's where the buyer has one, as only then the company can use it.
 */
import { l } from "./labels.ts";

const buyer = (column: string) => ({ via: "buyer_id", column });

export const DOCUMENTS = [
  {
    kind: "invoice",
    addOn: "invoices",
    table: "fee_invoices",
    name: l("Invoice"),
    module: "fees",
    feature: "fees",
    // Its original is handed to the buyer alone: on their page, by their link, by e-mail.
    issuedTo: { column: "buyer_id" },
    mapping: { customerName: { column: "billed_to" }, customerEmail: buyer("email"), customerTaxNumber: { column: "buyer_tax_id" } },
  },
  {
    kind: "credit-note",
    addOn: "invoices",
    table: "fee_credit_notes",
    name: l("Credit note"),
    module: "fees",
    feature: "fees",
    issuedTo: { column: "buyer_id" },
    // Made out to whom its invoice is: the name that one keeps.
    mapping: { customerName: { via: "document_id", column: "billed_to" }, customerEmail: buyer("email") },
  },
  {
    // An invoice taken back whole. It is drawn from the invoice's own row, so nothing of it follows from the shape.
    kind: "credit-note",
    addOn: "invoices",
    table: "fee_invoices",
    name: l("Cancellation"),
    module: "fees",
    feature: "fees",
    where: { column: "status", in: ["void"] },
    issuedTo: { column: "buyer_id" },
    mapping: {
      references: { column: "number" },
      referenceDate: { column: "issued_on" },
      issuedAt: { column: "voided_at" },
      customerName: { column: "billed_to" },
      customerEmail: buyer("email"),
      customerLines: { column: "buyer_street" },
      customerPostcode: { column: "buyer_postcode" },
      customerCity: { column: "buyer_city" },
      customerCountry: { column: "buyer_country" },
      customerPrivate: { column: "buyer_private" },
      customerTaxNumber: { column: "buyer_tax_id" },
      buyerReference: { column: "buyer_reference" },
      serviceFrom: { column: "service_from" },
      serviceTo: { column: "service_to" },
      currency: { column: "currency" },
      taxName: { column: "tax_name" },
      taxRate: { column: "tax_rate" },
      taxNote: { column: "tax_note" },
      taxNoteText: { column: "tax_note_text" },
      taxBy: { column: "tax_by" },
      subtotal: { column: "subtotal" },
      tax: { column: "tax" },
      total: { column: "total" },
      items: {
        collection: {
          table: "fee_invoice_lines",
          via: "document_id",
          orderBy: "position",
          columns: { desc: "description", qty: "qty", unit: "unit", date: "service_on", rate: "rate", price: "rate", discount: "discount", discountKind: "discount_kind", share: "share_pct", amount: "amount", taxRate: "tax_rate", tax: "tax", exemptReason: "exempt_reason" },
        },
      },
    },
  },
];
