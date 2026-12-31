/** The invoices of the signed-in person and the printed one, as the page asks Adminium for them. */
import type { PublicClient } from "@adminiumjs/public-client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { whenMade } from "../lib/paper.ts";
import { rawDoors, type RawDoors } from "./doors.ts";
import { invoicePaper, myInvoices } from "./publicFees.ts";

const invoice = { id: "7", no: "INV-0007", what: "Term 1", amount: 90, state: "due" as const, due: null, paid: null };
const refs = { school_fee_invoices_verified: { actions: ["read"], expose: ["id"] } };

function client(render: (input: unknown) => Promise<unknown>) {
  return {
    config: async () => ({ refs }),
    session: () => ({ token: "held", level: "verified", expiresAt: 0 }),
    list: async (ref: string) => ({ data: ref === "fee_invoices" ? [{ id: 7, number: "INV-0007", title: "Term 1", total: "90.00", balance: "90.00", status: "sent" }] : [] }),
    documents: { render, contentUrl: (id: string) => `https://school.example/api/v1/public/documents/${id}/content` },
  } as unknown as PublicClient;
}

describe("the printed invoice", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("an invoice on the page has the key its paper is opened by", async () => {
    expect((await myInvoices(client(async () => ({}))))[0]).toMatchObject({ id: "7", no: "INV-0007", state: "due" });
  });

  it("one the school declared void owes nothing, whatever its balance says", async () => {
    const rows: Record<string, unknown[]> = {
      fee_invoices: [
        { id: 7, number: "INV-0007", title: "Term 1", total: "90.00", balance: "90.00", status: "void", issued_on: "2026-10-02" },
        { id: 6, number: "INV-0006", title: "Term 1", total: "90.00", balance: "0.00", status: "void", issued_on: "2026-10-01" },
      ],
    };
    const one = { list: async (ref: string) => ({ data: rows[ref] ?? [] }) } as unknown as PublicClient;
    expect((await myInvoices(one)).map((i) => [i.no, i.state])).toEqual([["INV-0007", "void"], ["INV-0006", "void"]]);
  });

  it("is drawn for the row and fetched with the key and the person's session", async () => {
    const asked: unknown[] = [];
    const c = client(async (input) => {
      asked.push(input);
      return { id: "doc-1" };
    });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:1" }));
    const sent: [string, unknown][] = [];
    const raw = rawDoors({
      baseUrl: "https://school.example",
      publishableKey: "key",
      client: c,
      fetch: (async (url: string, init: { headers: unknown }) => {
        sent.push([url, init.headers]);
        return new Response(new Blob(["%PDF"], { type: "application/pdf" }), { headers: { "content-disposition": 'attachment; filename="INV-0007.pdf"', "content-type": "application/pdf" } });
      }) as unknown as typeof fetch,
    });
    expect(await invoicePaper(c, raw, invoice, "de-DE")).toEqual({ url: "blob:1", name: "INV-0007.pdf", drawn: true });
    expect(asked[0]).toMatchObject({ kind: "invoice", id: "7", locale: "de-DE" });
    await invoicePaper(c, raw, { id: "9", no: "CN-0001", credit: true }, "de-DE");
    expect(asked[1]).toMatchObject({ kind: "credit-note", id: "9" });
    expect(sent.slice(0, 1)).toEqual([["https://school.example/api/v1/public/documents/doc-1/content", { authorization: "Bearer key", "x-adminium-public-session": "held" }]]);
  });

  it("passes a refusal on, with its code", async () => {
    const c = client(async () => ({ id: "doc-1" }));
    const raw = rawDoors({ baseUrl: "https://school.example", publishableKey: "key", client: c, fetch: (async () => new Response(JSON.stringify({ error: { code: "PUBLIC_CLAIM_LEVEL" } }), { status: 401 })) as unknown as typeof fetch });
    await expect(invoicePaper(c, raw, invoice, "en-US")).rejects.toMatchObject({ status: 401, code: "PUBLIC_CLAIM_LEVEL" });
    await expect(invoicePaper(c, null as RawDoors | null, invoice, "en-US")).rejects.toThrow("printed invoice");
  });

  it("asks again only while the original is being made", async () => {
    let n = 0;
    const making = () => (++n < 3 ? Promise.reject(Object.assign(new Error(), { code: "PUBLIC_DOCUMENT_BEING_MADE" })) : Promise.resolve("made"));
    expect(await whenMade(making, [0, 0, 0])).toBe("made");
    let m = 0;
    await expect(whenMade(() => ((m += 1), Promise.reject(new Error("no"))), [0, 0])).rejects.toThrow("no");
    expect(m).toBe(1);
  });
});
