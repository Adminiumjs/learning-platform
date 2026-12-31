/**
 * Fees (O5; CR-INV-1, CR-INV-2): the school's invoices, built on the Invoices add-on's `invoices/invoice@4` shape,
 * so Adminium keeps the shape's rules on them (numbers without gaps, each line's tax, the balance falling as payments
 * are recorded, a sent invoice locked, credit notes that never pass what was paid, reminders), and the add-on prints
 * them. The app spells out every column of each part, as the shape has it (`shapes/invoices-invoice-4.json`, a copy of
 * Invoices 1.0.70's), naming its own tables where the shape names a part, and adds its own: whom the invoice is for.
 *
 * In the Fees part (`modules.ts`), on while Invoices is installed and connected; out of an install without it.
 */
import shape from "../shapes/invoices-invoice-4.json" with { type: "json" };
import quoteShape from "../shapes/invoices-quote-1.json" with { type: "json" };
import { at, bool, fk, int, KEPT_FOR_TAX, opt, text, type Column, type Table } from "../columns.ts";
import { l } from "../labels.ts";

/** The shape's parts, and the app's table for each. */
export const FEE_TABLES = { document: "fee_invoices", lines: "fee_invoice_lines", payments: "fee_invoice_payments", credits: "fee_credit_notes" } as const;
/** The quote shape's, which an invoice line may come from: the app keeps the tables, and makes no quotes (yet). */
export const QUOTE_TABLES = { document: "fee_quotes", lines: "fee_quote_lines" } as const;
type Part = keyof typeof FEE_TABLES;

/** The shape's words, with each part it names read as the app's table: a link, a total's rows, a state's children. */
function namer(tables: Readonly<Record<string, string>>, others: Readonly<Record<string, string>> = {}) {
  const named = (value: unknown, key = ""): unknown => {
    if (typeof value === "string") {
      if (key === "references" && others[value] !== undefined) return others[value];
      return (key === "references" || key === "from" || key === "table") && tables[value] !== undefined ? tables[value] : value;
    }
    if (Array.isArray(value)) return value.map((v) => named(v, key));
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [key === "children" && tables[k] !== undefined ? tables[k] : k, named(v, k)]));
    }
    return value;
  };
  return named;
}
const named = namer(FEE_TABLES, { "quote@1/document": QUOTE_TABLES.document });
const quoteNamed = namer(QUOTE_TABLES);

const parts = shape.parts as unknown as Record<Part, { columns: Column[]; states?: Record<string, unknown> }>;
/** The part's states, with the app's own columns that stay writable on a sent invoice (`lock.except`). */
function statesOf(part: Part, writable: string[]): Record<string, unknown> | undefined {
  const states = parts[part].states === undefined ? undefined : (named(parts[part].states) as Record<string, unknown> & { lock?: { except?: string[] } });
  if (states === undefined || writable.length === 0 || states.lock === undefined) return states;
  return { ...states, lock: { ...states.lock, except: [...(states.lock.except ?? []), ...writable] } };
}
/**
 * Whom an invoice is made out to comes from its buyer's record as it is written, and again as its buyer is changed: a
 * draft moved to somebody else never keeps the first one's address or VAT ID. What is typed on the invoice itself stays.
 */
const FROM_BUYER: Readonly<Record<string, string>> = {
  buyer_tax_id: "bill_tax_id",
  buyer_street: "bill_street",
  buyer_postcode: "bill_postcode",
  buyer_city: "bill_city",
  buyer_country: "bill_country",
  buyer_private: "bill_private",
  buyer_reference: "bill_reference",
};
const fromBuyer = (column: Column, from: string): Column => ({ ...column, rules: { ...column.rules, ...(from === "bill_private" ? {} : { personal: true }), copy: { via: "buyer_id", from } } });
const partOf = (part: Part, ref: string, label: string, plural: string, own: Column[] = [], more: Partial<Table> = {}, writable: string[] = []): Table => {
  const states = statesOf(part, writable);
  return {
    ref,
    label: l(label),
    labelPlural: l(plural),
    module: "fees",
    builtOn: "invoices/invoice@4",
    part,
    columns: [...(named(parts[part].columns) as Column[]).map((c) => (part === "document" && FROM_BUYER[c.ref] !== undefined ? fromBuyer(c, FROM_BUYER[c.ref]!) : c)), ...own],
    ...(states === undefined ? {} : { states }),
    ...more,
  };
};

export const FEE_INVOICES: Table = partOf("document", FEE_TABLES.document, "Invoice", "Invoices", [
  // What it is for, as the payer reads it on their money page ("Teen B1 · Term 1 fee").
  text("title", 120, "For", opt),
  // Whom it bills and for whom (a guardian or a company pays for a student, D39, D41), and what it is a fee of.
  fk("buyer_id", "people", "Billed to", true),
  // The name on it, taken from the buyer as the invoice is written (`people.billed_name`) and written again as it is
  // sent: a sent invoice keeps the name it went out with, whatever the person's record says later.
  text("billed_to", 200, "Name on the invoice", { ...opt, rules: { personal: true, copy: { via: "buyer_id", from: "billed_name" } } }),
  // Stamped to have the invoice's e-mail written again, to the buyer's address as it is then (`mail.ts`).
  at("mail_again_at", "E-mail sent again at", opt),
  fk("student_id", "people", "Student", true),
  fk("class_id", "classes", "Class", true),
  fk("course_id", "courses", "Course", true),
  fk("term_id", "terms", "Term", true),
  // D38: the student's place in the class the fee is for, and the school's switch. While it is on and the invoice is
  // sent and not paid, the place counts it (`class_members.fee_due_on`): past its due day the place opens nothing,
  // and the moment it is paid the place opens again. Progress is never touched. The switch stays writable once sent.
  fk("place_id", "class_members", "Place", true),
  bool("pause_overdue", "Pause access while overdue", false),
  // While it is not paid: the invoice's own balance, which Adminium keeps and works the formula out again by (LA64).
  int("pause_counts", "Pauses access", {
    default: 0,
    rules: { formula: { if: [{ and: [{ eq: ["pause_overdue", true] }, { eq: ["status", "sent"] }, { neq: ["balance", 0] }] }, 1, 0] } },
  }),
], { keyField: "number", keep: KEPT_FOR_TAX }, ["pause_overdue", "mail_again_at"]);
export const FEE_INVOICE_LINES: Table = partOf("lines", FEE_TABLES.lines, "Invoice line", "Invoice lines", [], { keep: KEPT_FOR_TAX });
export const FEE_INVOICE_PAYMENTS: Table = partOf("payments", FEE_TABLES.payments, "Invoice payment", "Invoice payments", [], { keep: KEPT_FOR_TAX });
// Whom the credit note's invoice bills, kept on it so the payer reads their own credit notes by their own row.
export const FEE_CREDIT_NOTES: Table = partOf("credits", FEE_TABLES.credits, "Credit note", "Credit notes", [
  { ...fk("buyer_id", "people", "Billed to", true), rules: { copy: { via: "document_id", from: "buyer_id", mode: "always", follow: true } } },
], { keep: KEPT_FOR_TAX });

const quoteParts = quoteShape.parts as unknown as Record<"document" | "lines", { columns: Column[]; states?: Record<string, unknown> }>;
const quotePartOf = (part: "document" | "lines", label: string, plural: string, more: Partial<Table> = {}): Table => ({
  ref: QUOTE_TABLES[part],
  label: l(label),
  labelPlural: l(plural),
  module: "fees",
  builtOn: "invoices/quote@1",
  part,
  columns: quoteNamed(quoteParts[part].columns) as Column[],
  ...(quoteParts[part].states === undefined ? {} : { states: quoteNamed(quoteParts[part].states) as Record<string, unknown> }),
  ...more,
});
export const FEE_QUOTES: Table = quotePartOf("document", "Quote", "Quotes");
export const FEE_QUOTE_LINES: Table = quotePartOf("lines", "Quote line", "Quote lines");

export const FEE_TABLE_LIST: Table[] = [FEE_QUOTES, FEE_QUOTE_LINES, FEE_INVOICES, FEE_INVOICE_LINES, FEE_INVOICE_PAYMENTS, FEE_CREDIT_NOTES];
