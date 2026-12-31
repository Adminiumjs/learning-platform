/**
 * What the Invoices add-on prints for the Fees part: the invoice that goes with the `invoice-sent` mail, and a credit note.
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
];
