/**
 * E5 AND THE FORMS ADD-ON ON A BUILT ADMINIUM (plan 92 T15a): a quiz's host row links a Forms row by its uuid key
 * (`assignments.form_id` is text, F1), and the teacher is given Forms' page while Forms is here (`page:@forms:view`,
 * `roles.addOnPages`). A teacher linking a quiz they just made waits on LA34 and on the dashboard carrying `form=` into
 * the app's frame (`todo`s below).
 *
 * Runs where `contract.test.ts` runs, with the Forms add-on built (`testing/addOns.ts`); four ports from
 * `QUIZ_PORT_BASE` (5071).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { linkForm, loadQuiz } from "../screens/staff/QuizSettings.tsx";
import { FORMS_ADD_ON, formsMissing, packAddOn } from "../testing/addOns.ts";
import { ENGINES, missing, ok, serverVersion } from "../testing/contract-harness.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";
import type { Row } from "../staff/port.ts";

const why = missing() ?? formsMissing();
const PORT_BASE = Number(process.env["QUIZ_PORT_BASE"] ?? 5071);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");

describe.skipIf(why !== null)(`E5 with Forms on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let formId = "";
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_quiz_${engine}${SUFFIX}`, { addOns: [packAddOn(FORMS_ADD_ON)] });
        const schema = ok(await at.owner.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${at.connectionId}/schema`)).model.tables;
        const forms = schema.find((x) => /(^|[._])forms_forms$/.test(x.name))!;
        const values = { name: "Unit 4 check", slug: `unit-4-check-${engine}`, kind: "form", definition: { fields: [] }, settings: {}, updated_at: new Date().toISOString() };
        formId = String(ok(await at.owner.post<{ data: Row }>(`/api/v1/data/${at.connectionId}/${encodeURIComponent(forms.id)}`, { values }), 201).data["id"]);
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("the owner links Unit 4 check to its questions by their uuid; a number is refused", async () => {
        const owner = await at.port("owner");
        const quiz = (await owner.rows("assignments")).find((a) => a["title"] === "Unit 4 check")!;
        const d = await loadQuiz(owner, quiz["id"]);
        await expect(owner.update("assignments", quiz["id"], { form_id: "12" })).rejects.toThrow();
        expect(await linkForm(owner, d.assignment, formId, t)).toMatchObject({ form_id: formId });
        expect((await owner.rows("assignments")).find((a) => a["id"] === quiz["id"])!["form_id"]).toBe(formId);
      });

      it("the teacher is given Forms' page while Forms is here; the office is not", async () => {
        const pagesOf = async (who: "teacher" | "office") => JSON.stringify(ok(await at.callers[who].get("/api/v1/bootstrap")));
        expect(await pagesOf("teacher")).toMatch(/forms/);
        expect((await pagesOf("office")).includes('"forms"')).toBe(false);
      });

      it.todo("LA34: the teacher links a quiz they just made in Forms (a forms row no host links yet)");
      it.todo("dashboard-search (F3, LA35 for rc.18): Forms' way back (`form=<key>`) reaches the app's frame inside the dashboard");
    });
  });
});
