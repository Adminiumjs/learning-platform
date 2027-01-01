/**
 * E5 AND THE FORMS ADD-ON ON A BUILT ADMINIUM (plan 92 T15a): a quiz's host row links a Forms row by its uuid key
 * (`assignments.form_id` is text, F1), and the teacher is given Forms' page while Forms is here (`page:@forms:view`,
 * `roles.addOnPages`). A teacher who makes quizzes in Forms links one and exports its questions (LA34, Forms 1.0.52); the dashboard carries `form=` into
 * the app's frame (`todo`s below).
 *
 * Runs where `contract.test.ts` runs, with the Forms add-on built (`testing/addOns.ts`); four ports from
 * `QUIZ_PORT_BASE` (5071).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { linkForm, loadQuiz } from "../screens/staff/QuizSettings.tsx";
import { loadCourseSource, quizWriter } from "../screens/staff/CourseIO.tsx";
import { courseFile, exportZip, planImport, writeImport } from "../lib/course-io/format.ts";
import { FORMS_ADD_ON, formsMissing, packAddOn } from "../testing/addOns.ts";
import { ENGINES, missing, ok, serverVersion } from "../testing/contract-harness.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";
import { openSchool, reachable, signIn } from "../testing/learners.ts";
import type { Row } from "../staff/port.ts";

const why = missing() ?? formsMissing();
const PORT_BASE = Number(process.env["QUIZ_PORT_BASE"] ?? 5071);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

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

      it("S13: a learner who holds the course takes the quiz through the quiz door: drawn, saved, handed in, scored by Adminium's key", async () => {
        const owner = await at.port("owner");
        const schema = ok(await at.owner.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${at.connectionId}/schema`)).model.tables;
        const forms = schema.find((x) => /(^|[._])forms_forms$/.test(x.name))!;
        const en = (v: string) => ({ "en-US": v });
        const definition = {
          v: 1,
          kind: "quiz",
          languages: ["en-US"],
          defaultLanguage: "en-US",
          title: en("Unit 5 check"),
          questions: [
            { id: "qcap", kind: "one", label: en("Capital of Portugal?"), choices: [{ id: "lisbon", label: en("Lisbon") }, { id: "porto", label: en("Porto") }] },
            { id: "qgo", kind: "short", label: en("Past of go?") },
          ],
          ending: { kind: "words", words: en("Handed in.") },
        };
        const formsAt = `/api/v1/data/${at.connectionId}/${encodeURIComponent(forms.id)}`;
        const made = ok(await at.owner.post<{ data: Row }>(formsAt, { values: { name: "Unit 5 check", slug: `unit-5-check-${engine}`, kind: "quiz", definition, settings: {}, updated_at: new Date().toISOString() } }), 201).data;
        const quizForm = String(made["id"]);
        // Published, as Forms' builder does: the copy a go is drawn from.
        const live = await at.owner.patch(`${formsAt}/${encodeURIComponent(quizForm)}`, { values: { state: "live", published: { definition, settings: {} } } });
        expect(live.status, JSON.stringify(live.body).slice(0, 400)).toBe(200);
        // The key is Adminium's, never the form's: written by staff who may change the form.
        ok(await at.owner.put(`/api/v1/quiz-keys/${at.connectionId}/forms/${encodeURIComponent(quizForm)}`, { key: { v: 1, questions: { qcap: { kind: "one", right: "lisbon" }, qgo: { kind: "short", accepted: ["went"], points: 2 } }, pass: 50 } }));
        // A quiz on a course a learner holds, linked to it, open now, two goes.
        const enrolment = (await owner.rows("enrolments")).find((e) => e["state"] === "active" && e["way"] === "paid" && e["class_id"] == null)!;
        const learnerName = str((await owner.rows("people")).find((p) => p["id"] === enrolment["person_id"])!["name"]);
        const lesson = await owner.create("lessons", { course_id: enrolment["course_id"], title: "Unit 5", position: 90, kind: "quiz", needs_check: true });
        const doneOf = async () => Number((await owner.rows("enrolments")).find((e) => e["id"] === enrolment["id"])!["lessons_done"]);
        const quiz = await owner.create("assignments", { course_id: enrolment["course_id"], lesson_id: lesson["id"], kind: "quiz", title: "Unit 5 check", attempts: 2, reveal: "after_hand_in", form_id: quizForm, opens_at: new Date(Date.now() - 60_000).toISOString() });
        const school = await openSchool(at);
        const learner = await signIn(at, school, await reachable(at, learnerName));
        const view = await learner.port.quiz(str(quiz["id"]));
        expect([view.attempts, view.taken, view.reveal]).toEqual([2, [], "after_hand_in"]);
        const go = await learner.port.startAttempt(str(quiz["id"]));
        if ("refused" in go) throw new Error(`refused: ${go.refused}`);
        expect(go.questions.map((q) => [q.kind, q.text])).toEqual([["single", "Capital of Portugal?"], ["short", "Past of go?"]]);
        expect(go.questions[0]!.options).toEqual(["Lisbon", "Porto"]);
        await learner.port.saveAnswer(go.attempt.id, 1, 0);
        await learner.port.saveAnswer(go.attempt.id, 2, "went");
        // It is a lesson's check: a tick doesn't finish the lesson, passing does.
        expect(await learner.port.lesson(str(lesson["id"]))).toMatchObject({ finish: "check", done: false });
        await learner.port.markDone(str(lesson["id"]), true);
        expect((await learner.port.lesson(str(lesson["id"]))).done).toBe(false);
        const had = await doneOf();
        const scored = await learner.port.handInAttempt(go.attempt.id);
        expect([scored.state, scored.score, scored.scoreOf]).toEqual(["scored", 3, 3]);
        expect((await learner.port.lesson(str(lesson["id"]))).done).toBe(true);
        expect(await doneOf()).toBe(had + 1);
        // The attempt row is the quiz door's alone; the forms door never serves the quiz.
        await expect(owner.update("attempts", (await owner.rows("attempts")).find((a) => str(a["assignment_id"]) === str(quiz["id"]))!["id"], { score: 0 })).rejects.toThrow();
        const formsDoor = await fetch(`${at.server.base}/api/v1/public/forms/unit-5-check-${engine}`).then((r) => r.status);
        expect([401, 403, 404]).toContain(formsDoor);
      }, 240_000);
      it("the sample brings a quiz: Aylin takes Portuguese A1 check on a fresh install, scored by the sample's key", async () => {
        const owner = await at.port("owner");
        const quiz = (await owner.rows("assignments")).find((a) => a["kind"] === "quiz" && a["title"] === "Portuguese A1 check")!;
        expect(quiz, "the sample's quiz").toBeDefined();
        const school = await openSchool(at);
        const aylin = await signIn(at, school, await reachable(at, "Aylin Demir"));
        const go = await aylin.port.startAttempt(str(quiz["id"]));
        if ("refused" in go) throw new Error(`refused: ${go.refused}`);
        expect(go.questions.map((q) => q.kind)).toEqual(["single", "short", "multiple"]);
        await aylin.port.saveAnswer(go.attempt.id, 1, 0);
        await aylin.port.saveAnswer(go.attempt.id, 2, "sou");
        await aylin.port.saveAnswer(go.attempt.id, 3, [0, 1]);
        const scored = await aylin.port.handInAttempt(go.attempt.id);
        expect([scored.state, scored.score, scored.scoreOf]).toEqual(["scored", 3, 3]);
      }, 240_000);
      it("LA34: a teacher who makes quizzes in Forms links one to their course's quiz, reads its questions through the app, and exports them without the key; an import brings them back as a draft quiz", async () => {
        // The teacher holds Forms' own manager role beside the app's: they make the quiz in Forms' builder.
        const teacherPort = await at.port("teacher");
        const role = ok(await at.owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles.find((r) => /forms/i.test(r.name) && /manager/i.test(r.name))!;
        expect(role, "Forms' manager role").toBeDefined();
        ok(await at.owner.post(`/api/v1/users/${encodeURIComponent(teacherPort.me().id!)}/roles`, { roleId: role.id }));
        const teacher = await at.port("teacher");
        const en = (v: string) => ({ "en-US": v });
        const definition = {
          v: 1,
          kind: "quiz",
          languages: ["en-US"],
          defaultLanguage: "en-US",
          title: en("Unit 6 check"),
          questions: [{ id: "qwent", kind: "short", label: en("Past of go?") }],
          ending: { kind: "words", words: en("Handed in.") },
        };
        const made = await teacher.create("forms/forms", { name: "Unit 6 check", slug: `unit-6-check-${engine}`, kind: "quiz", definition, settings: {}, updated_at: new Date().toISOString() });
        const formKey = str(made["id"]);
        // Back on E5 with `form=`: the teacher links it to a quiz of their own course; linked, it is in their reach.
        const theirs = await teacher.rows("courses");
        const course = theirs.find((c) => c["title"] === "B1 Evenings — Term 1") ?? theirs[0]!;
        const quiz = await teacher.create("assignments", { course_id: course["id"], kind: "quiz", title: "Unit 6 check", attempts: 1, reveal: "after_hand_in" });
        await linkForm(teacher, quiz, formKey, t);
        // Published in Forms' builder and keyed, by the teacher (Forms 1.0.53 lets an app's role write the builder's columns).
        await teacher.update("forms/forms", formKey, { state: "live", published: { definition, settings: {} } });
        ok(await at.callers.teacher.put(`/api/v1/quiz-keys/${at.connectionId}/forms/${encodeURIComponent(formKey)}`, { key: { v: 1, questions: { qwent: { kind: "short", accepted: ["went"] } }, pass: 50 } }));
        const readBack = (await teacher.rows("forms/forms")).find((f) => str(f["id"]) === formKey)!;
        expect([readBack["state"], JSON.stringify(readBack["published"]).includes("Past of go?")]).toEqual(["live", true]);
        // The export carries the questions as published, never the key.
        const src = await loadCourseSource(teacher, course["id"]);
        const zip = exportZip(src, new Date().toISOString());
        const file = courseFile(src, new Date().toISOString());
        const carried = file.assignments.find((a) => a["title"] === "Unit 6 check")!;
        expect(JSON.stringify(carried.quiz?.definition)).toContain("Past of go?");
        // Nothing of an answer travels: the form's rows hold none, and the key is Adminium's alone.
        expect(JSON.stringify(file)).not.toMatch(/"(accepted|right|pass)"/);
        expect(file.waiting.some((w) => w.title === "Unit 6 check")).toBe(false);
        // Imported by the owner: a new draft course whose quiz names a new draft quiz in Forms with those questions.
        const owner = await at.port("owner");
        const plan = planImport(zip);
        if (typeof plan === "string") throw new Error(plan);
        const copy = await writeImport({ create: (ref, values) => owner.create(ref, values), quiz: quizWriter(owner) }, plan, " (copy)");
        const again = (await owner.rows("assignments")).find((a) => str(a["course_id"]) === str(copy["id"]) && a["title"] === "Unit 6 check")!;
        const draft = (await owner.rows("forms/forms")).find((f) => str(f["id"]) === str(again["form_id"]))!;
        expect([draft["kind"], draft["state"], JSON.stringify(draft["definition"]).includes("Past of go?")]).toEqual(["quiz", "draft", true]);
      }, 240_000);
      it("LA67: a quiz's maker publishes and keys it before and after linking it; another teacher may not, nor the maker someone else's quiz", async () => {
        const managers = ok(await at.owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        const forms = managers.find((r) => /forms/i.test(r.name) && /manager/i.test(r.name))!;
        const daniel = await at.port("teacher");
        await at.owner.post(`/api/v1/users/${encodeURIComponent(daniel.me().id!)}/roles`, { roleId: forms.id });
        const maker = await at.port("teacher");
        // Another teacher who makes quizzes too, Tomás of Teen B2.
        const other = await at.another("teacher-two", ["Teacher", forms.name]);
        const owner = await at.port("owner");
        const tomas = (await owner.rows("staff")).find((r) => r["name"] === "Tomás Reis")!;
        await owner.update("staff", tomas["id"], { user_id: (await other.port()).me().id });
        const otherPort = await other.port();
        const en = (v: string) => ({ "en-US": v });
        const definition = { v: 1, kind: "quiz", languages: ["en-US"], defaultLanguage: "en-US", title: en("Unit 7 check"), questions: [{ id: "qsee", kind: "short", label: en("Past of see?") }], ending: { kind: "words", words: en("Handed in.") } };
        const key = { v: 1, questions: { qsee: { kind: "short", accepted: ["saw"] } }, pass: 50 };
        const make = async (p: Awaited<ReturnType<typeof at.port>>, name: string) => str((await p.create("forms/forms", { name, slug: `${name.toLowerCase().replace(/\W+/g, "-")}-${engine}`, kind: "quiz", definition, settings: {}, updated_at: new Date().toISOString() }))["id"]);
        const publish = (p: Awaited<ReturnType<typeof at.port>>, form: string, name = "Unit 7 check") => p.update("forms/forms", form, { name, state: "live", published: { definition, settings: {} } });
        const keyAs = async (caller: typeof at.owner, form: string) => (await caller.put(`/api/v1/quiz-keys/${at.connectionId}/forms/${encodeURIComponent(form)}`, { key })).status;
        // Made by Daniel, linked by nobody yet: his, as its maker, and no one else's.
        const mine = await make(maker, "Unit 7 check");
        await publish(maker, mine);
        expect(await keyAs(at.callers.teacher, mine)).toBe(200);
        await expect(publish(otherPort, mine, "Taken over")).rejects.toThrow();
        expect(await keyAs(other.caller, mine)).not.toBe(200);
        // Linked to a quiz of his own course: still his, and still no one else's.
        const danielCourses = await maker.rows("courses");
        const course = danielCourses.find((c) => c["title"] === "B1 Evenings — Term 1") ?? danielCourses[0]!;
        const quiz = await maker.create("assignments", { course_id: course["id"], kind: "quiz", title: "Unit 7 check", attempts: 1, reveal: "after_hand_in" });
        await linkForm(maker, quiz, mine, t);
        await publish(maker, mine, "Unit 7 check, again");
        expect(await keyAs(at.callers.teacher, mine)).toBe(200);
        await expect(publish(otherPort, mine, "Taken over")).rejects.toThrow();
        expect(await keyAs(other.caller, mine)).not.toBe(200);
        expect((await owner.rows("forms/forms")).find((f) => str(f["id"]) === mine)!["name"]).toBe("Unit 7 check, again");
        // Someone else's: Tomás's quiz on his own course is his to publish, never Daniel's.
        const theirs = (await otherPort.rows("courses")).find((c) => !danielCourses.some((d) => d["id"] === c["id"]))!;
        expect(theirs, "a course Daniel does not teach").toBeDefined();
        const others = await make(otherPort, "Unit 8 check");
        const theirQuiz = await otherPort.create("assignments", { course_id: theirs["id"], kind: "quiz", title: "Unit 8 check", attempts: 1, reveal: "after_hand_in" });
        await linkForm(otherPort, theirQuiz, others, t);
        await publish(otherPort, others, "Unit 8 check");
        await expect(publish(maker, others, "Taken over")).rejects.toThrow();
        expect(await keyAs(at.callers.teacher, others)).not.toBe(200);
        expect((await owner.rows("forms/forms")).find((f) => str(f["id"]) === others)!["name"]).toBe("Unit 8 check");
      }, 300_000);
      // LA37 is in Adminium 0.4.2 (the dashboard opens a framed app with its address's query, `AppFrame`'s `frameQuery`);
      // E5 reads Forms' `form=<key>` (QuizSettings.tsx): its walk is a browser's, not a contract's.
    });
  });
});
