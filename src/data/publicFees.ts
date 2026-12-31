/**
 * S20m and G1 on live: the invoices that bill the signed-in person and the credit notes on them, the Fees part's tables
 * on the Invoices shape (`manifest/tables/fees.ts`), each read by the person's own row (`my_invoices`,
 * `my_credit_notes`). An install without Invoices has no such entries: no invoices.
 */
import type { PublicClient } from "@adminiumjs/public-client";

import { paperOf, whenMade, type Paper } from "../lib/paper.ts";
import { refFor, type RawDoors } from "./doors.ts";
import { WaitingDoor, type FeePaper, type MyInvoice } from "./port.ts";
import { listAll } from "./publicSource.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const day = (v: unknown) => (str(v) === null ? null : String(v).slice(0, 10));
const absent = (e: unknown) => (e as { status?: number }).status === 404;

/** The person's invoices, newest first. */
export async function myInvoices(client: Pick<PublicClient, "list">): Promise<MyInvoice[]> {
  const [invoices, credits] = await Promise.all([
    listAll(client, "fee_invoices").catch((e: unknown) => (absent(e) ? ([] as Row[]) : Promise.reject(e))),
    listAll(client, "fee_credit_notes").catch((e: unknown) => (absent(e) ? ([] as Row[]) : Promise.reject(e))),
  ]);
  return invoices
    .sort((a, b) => String(b["issued_on"] ?? "").localeCompare(String(a["issued_on"] ?? "")))
    .map((i) => {
      const balance = num(i["balance"]);
      const paidUp = i["status"] === "sent" && balance <= 0;
      const due = day(i["due_on"]);
      return {
        id: String(i["id"]),
        no: str(i["number"]) ?? "",
        what: str(i["title"]) ?? "",
        amount: num(i["total"]),
        // Taken back by the school: nothing is owed on it, whatever its balance says.
        state: i["status"] === "void" ? ("void" as const) : paidUp ? ("paid" as const) : ("due" as const),
        due,
        paid: null,
        balance,
        student: str(i["student_id"]),
        credits: credits
          .filter((c) => String(c["document_id"]) === String(i["id"]))
          .map((c) => ({ id: String(c["id"]), no: str(c["number"]) ?? "", amount: num(c["amount"]), date: day(c["issued_on"]), why: str(c["reason"]) })),
        pauses: num(i["pause_counts"]) === 1,
      };
    });
}

/** The printed invoice or credit note: Adminium draws it (or finds the one drawn), the page fetches it with the person's session. */
export async function invoicePaper(client: PublicClient, raw: RawDoors | null, paper: FeePaper, locale: string): Promise<Paper> {
  const { id } = paper;
  const [kind, table] = paper.credit === true ? (["credit-note", "fee_credit_notes"] as const) : (["invoice", "fee_invoices"] as const);
  if (raw === null || id === undefined) throw new WaitingDoor(["the printed invoice"]);
  const ref = refFor((await client.config()).refs, table, "read") ?? table;
  const drawn = await whenMade(() => client.documents.render({ kind, ref, id, locale }));
  const file = await raw.file(client.documents.contentUrl(drawn.id));
  return paperOf(file.blob, file.disposition, paper.no);
}
