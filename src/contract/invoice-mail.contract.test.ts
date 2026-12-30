/**
 * AN INVOICE'S MAIL AFTER AN UPDATE, ON EVERY ENGINE. Until 0.2.5 the app did not say whom an invoice bills, so Invoices
 * drew none and the mail that carries it failed. A school on that release updates to this build: the next invoice goes
 * out with its mail, and the one sent before it opens too.
 *
 * Runs where `contract.test.ts` runs, with the Invoices add-on built (`INVOICES_ADD_ON`); four ports from
 * `INVOICE_MAIL_PORT_BASE` (5581).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { INVOICES_ADD_ON, invoicesMissing, packAddOn } from "../testing/addOns.ts";
import { appBundle, ENGINES, missing, ok, serverVersion } from "../testing/contract-harness.ts";
import { opensOnlyFor, sendInvoice, type SentInvoice } from "../testing/invoiceMail.ts";
import { openSchool, reachable, signIn } from "../testing/learners.ts";
import { releasedApp } from "../testing/released.ts";
import { ADMIN, installTessera, type Tessera } from "../testing/staffInstall.ts";

const why = missing() ?? invoicesMissing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1" && missing() !== null) throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["INVOICE_MAIL_PORT_BASE"] ?? 5581);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const FROM = "0.2.5";

describe.skipIf(why !== null)(`an invoice's mail after an update on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let before: SentInvoice;
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_invmail_${engine}${SUFFIX}`, { addOns: [packAddOn(INVOICES_ADD_ON)], app: await releasedApp(FROM) });
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it(`on ${FROM} the mail fails: nothing says whom the invoice bills`, async () => {
        await openSchool(at);
        await reachable(at, "Aylin Demir");
        before = await sendInvoice(at, "Aylin Demir");
        expect(before.mail["status"], JSON.stringify(before.mail).slice(0, 800)).toBe("failed");
      }, 240_000);

      it("updated, the next invoice goes out with its mail, and the one before opens for the one it bills", async () => {
        const next = appBundle();
        expect([200, 201]).toContain((await at.owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(next.integrity)}`, next.buffer)).status);
        const plan = ok(await at.owner.post<{ plan: { installable: boolean; problems: unknown[] } }>("/api/v1/apps/plan", { key: next.key, version: next.version, connectionId: at.connectionId })).plan;
        expect([plan.installable, plan.problems], JSON.stringify(plan).slice(0, 2_000)).toEqual([true, []]);
        const updated = await at.owner.post<{ from: string; to: string }>(`/api/v1/apps/${next.key}/update?connectionId=${encodeURIComponent(at.connectionId)}`, { publicWider: true, publicAccess: true });
        expect([updated.status, updated.body.from, updated.body.to], JSON.stringify(updated.body).slice(0, 2_000)).toEqual([200, FROM, next.version]);
        await at.owner.signIn(ADMIN.email, ADMIN.password);
        const school = await openSchool(at);
        const billed = await signIn(at, school, await reachable(at, "Aylin Demir"));
        const other = await signIn(at, school, await reachable(at, "Rita Costa"));
        const after = await sendInvoice(at, "Aylin Demir");
        expect(after.mail["status"], JSON.stringify(after.mail).slice(0, 800)).toBe("sent");
        await opensOnlyFor(at, after, billed, other);
        await opensOnlyFor(at, before, billed, other, false);
      }, 300_000);
    });
  });
});
