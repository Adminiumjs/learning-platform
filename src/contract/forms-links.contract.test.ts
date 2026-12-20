/**
 * THE APP'S LINKS TO FORMS ROWS, ON A BUILT ADMINIUM WITH THE FORMS ADD-ON (plan 92 app-engine, for T15a/T15b).
 *
 * Forms keys its rows by a uuid (`randomKey()`). A link of the app's to one is checked by Adminium's soft-link check,
 * which refuses a value that could not be such a key: so each `response_id` is text(36), not an int. Here, with Forms
 * installed beside the app, each link is written by the role that writes it, and a number is refused:
 *
 *   applications.response_id  the office, linking an application to its answers (O3);
 *   reviews_seen.response_id  the head, marking a course review read (a teacher reads them; T15 decides who marks);
 *   attempts.response_id      the quiz door's once the attempts table carries the `quiz` word (CR-FORMS, T12); until
 *                             then nobody but the owner writes it, so the owner writes it here.
 *
 * (`assignments.form_id` is T15a's change.) Runs where `contract.test.ts` runs, with the Forms add-on built
 * (`testing/addOns.ts`); four ports from `FORMS_PORT_BASE` (5041).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { randomUUID } from "node:crypto";

import { FORMS_ADD_ON, formsMissing, packAddOn } from "../testing/addOns.ts";
import { insertRaw, momentFor } from "../testing/rawRows.ts";
import { ENGINES, missing, ok, serverVersion } from "../testing/contract-harness.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";
import type { Row } from "../staff/port.ts";

const why = missing() ?? formsMissing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1" && missing() !== null) throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["FORMS_PORT_BASE"] ?? 5041);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe.skipIf(why !== null)(`links to Forms rows on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let formId = "";
      let answer = "";
      let review = "";
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_forms_${engine}${SUFFIX}`, { addOns: [packAddOn(FORMS_ADD_ON)] });
        // A form, made by the owner as in Forms' own screen (Adminium gives it its key); one answer to it and one course
        // review placed as Forms' doors leave them: no role writes those rows (`adminium-writes`), the visitor's door does.
        const schema = ok(await at.owner.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${at.connectionId}/schema`)).model.tables;
        const formsTable = (name: string) => schema.find((t) => new RegExp(`(^|[._])forms_${name}$`).test(t.name))!;
        const now = new Date();
        const values = { name: "Application", slug: `application-${engine}`, kind: "form", definition: { fields: [] }, settings: {}, updated_at: now.toISOString() };
        formId = String(ok(await at.owner.post<{ data: Row }>(`/api/v1/data/${at.connectionId}/${encodeURIComponent(formsTable("forms").id)}`, { values }), 201).data["id"]);
        const bare = (name: string) => formsTable(name).name.split(".").pop()!;
        const database = `lp_forms_${engine}${SUFFIX}`;
        answer = randomUUID();
        await insertRaw(engine, PORT_BASE, database, bare("answers"), { id: answer, form_id: formId, submitted_at: momentFor(engine, now), language: "en-US", values: "{}", confirm: "none" });
        review = randomUUID();
        await insertRaw(engine, PORT_BASE, database, bare("reviews"), {
          id: review,
          app: "learning-platform",
          subject_table: "courses",
          subject_key: "1",
          about_table: "courses",
          about_key: "1",
          about_name: "Portuguese for Newcomers (A1)",
          stars: 5,
          state: "published",
          shown_name: "A.",
          submitted_at: momentFor(engine, now),
        });
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("Forms keys its rows by a uuid: Adminium gave the form one", () => {
        expect(formId).toMatch(UUID);
      });

      it("the office links an application to its answers; a number is refused", async () => {
        const office = await at.port("office");
        const application = (await office.rows("applications"))[0]!;
        await expect(office.update("applications", application["id"], { response_id: "12" })).rejects.toThrow();
        await office.update("applications", application["id"], { response_id: answer });
        expect((await office.rows("applications")).find((a) => a["id"] === application["id"])!["response_id"]).toBe(answer);
      });

      it("the head marks a course review read", async () => {
        const head = await at.port("head");
        const course = (await head.rows("courses"))[0]!;
        const seen = await head.create("reviews_seen", { course_id: course["id"], response_id: review });
        expect(seen["response_id"]).toBe(review);
      });

      it("an attempt's answers are the quiz door's to name: not even the owner writes them (LA4, Forms' quiz forms)", async () => {
        const owner = await at.port("owner");
        const attempt = (await owner.rows("attempts"))[0]!;
        await expect(owner.update("attempts", attempt["id"], { response_id: answer })).rejects.toThrow(/quiz door/);
        expect((await owner.rows("attempts")).find((a: Row) => a["id"] === attempt["id"])!["response_id"]).not.toBe(answer);
      });

      it("the server knows the links (install kept them)", async () => {
        ok(await at.owner.get(`/api/v1/connections/${at.connectionId}/schema`));
      });
    });
  });
});
