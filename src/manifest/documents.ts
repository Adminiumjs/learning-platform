/**
 * What the Invoices add-on prints for the Fees part: the invoice that goes with the `invoice-sent` mail.
 *
 * Its lines, amounts, dates and tax are read from the shape the table is built on (`invoices/invoice@3`). Who is billed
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
    mapping: { customerName: { column: "billed_to" }, customerEmail: buyer("email"), customerTaxNumber: { column: "buyer_tax_id" } },
  },
];
