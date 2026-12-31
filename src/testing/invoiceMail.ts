/** An invoice of the Fees part sent to somebody, its mail, and who can open the printed invoice (contract tests only). */
import { expect } from "vitest";

import { refFor } from "../data/doors.ts";
import type { Row } from "../staff/port.ts";
import { ok, until } from "./contract-harness.ts";
import type { Learner } from "./learners.ts";
import { KEY, type Tessera } from "./staffInstall.ts";

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export interface SentInvoice {
  id: unknown;
  no: string;
  buyer: Row;
  /** The `invoice-sent` message once it went, failed or was skipped. */
  mail: Row;
}

/** Whether an address was sent a mail that names an invoice. */
export async function mailed(at: Tessera, email: string, no: string): Promise<boolean> {
  const messages = (await (await fetch(`${at.server.sink}/messages`)).json()) as { to: string[]; subject: string; text: string }[];
  return messages.some((m) => m.to.some((to) => to.includes(email)) && `${m.subject} ${m.text}`.includes(no));
}

/** Finance bills a sample person and sends the invoice. */
export async function sendInvoice(at: Tessera, name: string): Promise<SentInvoice> {
  const finance = await at.port("finance");
  const owner = await at.port("owner");
  const buyer = (await owner.rows("people")).find((p) => p["name"] === name)!;
  const { id } = await finance.create("fee_invoices", { title: "Printed", buyer_id: buyer["id"], student_id: buyer["id"] });
  await finance.create("fee_invoice_lines", { document_id: id, position: 1, description: "Printed line", qty: 1, rate: 75 });
  await finance.update("fee_invoices", id as string, { status: "sent" });
  const no = str((await finance.rows("fee_invoices")).find((i) => i["id"] === id)!["number"]);
  const mail = await until(async () => {
    const found = (await owner.rows("outbox")).find((m) => str(m["invoice_id"]) === str(id) && m["kind"] === "invoice-sent");
    // "sent" is written as Adminium starts to send it: gone is what the sink holds.
    if (found?.["status"] === "sent") return (await mailed(at, str(buyer["email"]), no)) ? found : undefined;
    return ["failed", "skipped"].includes(str(found?.["status"])) ? found : undefined;
  }, "the invoice's mail to go", 180_000);
  return { id, no, buyer, mail };
}

/** The one it bills opens the invoice on their page; another person does not. It names its buyer. */
export async function opensOnlyFor(at: Tessera, invoice: SentInvoice, billed: Learner, other: Learner): Promise<void> {
  const open = async (who: Learner) => {
    const { refs } = await who.client.config();
    return who.raw.send<{ data: { id: string } }>("POST", "/public/documents/render", { kind: "invoice", ref: refFor(refs, "fee_invoices", "read"), id: invoice.id });
  };
  expect((await open(billed)).data.id).not.toBe("");
  await expect(open(other)).rejects.toThrow();
  const caller = at.callers.owner;
  const reply = await caller.post<{ printUrl: string }>(`/api/v1/apps/${KEY}/documents/render`, { kind: "invoice", ref: "fee_invoices", pk: { id: invoice.id }, locale: "en-US" });
  const page = await (await caller.fetcher()(`${at.server.base}${ok(reply, reply.status === 201 ? 201 : 200).printUrl}`)).text();
  for (const said of [invoice.no, "Printed line", str(invoice.buyer["name"])]) expect(page, said).toContain(said);
}
