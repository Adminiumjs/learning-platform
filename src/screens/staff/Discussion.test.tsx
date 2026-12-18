/**
 * E9 Discussion and reviews on the sample: Daniel's three unanswered questions (Mei Lin, Kenji Sato, Tiago Almeida),
 * an answer as the teacher and as the assistant, a report decided as the teacher (hide, with a reason; never naming the
 * reporter), Kofi's variant (reports about him go to the lead teacher), and who may not decide.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff, type Persona } from "../../staff/sampleStaff.ts";
import Discussion, { answer, authorOf, decide, loadDiscussion, reportsOf, unanswered } from "./Discussion.tsx";
import { nowOf } from "./teach.ts";

const t = translator("en-US");
const draw = async (persona: Persona) => {
  const port = sampleStaff(persona);
  return renderToStaticMarkup(
    <I18nProvider>
      <Discussion port={port} preload={await loadDiscussion(port)} />
    </I18nProvider>,
  );
};

describe("E9's reading", () => {
  it("unanswered first, oldest first: Mei Lin, Kenji Sato, Tiago Almeida; Omar's hidden post is not a question", async () => {
    const port = sampleStaff("daniel");
    const d = await loadDiscussion(port);
    expect(unanswered(d, port.me()).map((p) => authorOf(d, p, "?").name)).toEqual(["Mei Lin", "Kenji Sato", "Tiago Almeida"]);
    expect(reportsOf(d, port.me())).toMatchObject({ open: [], decided: [expect.objectContaining({ reason: "off_topic" })] });
  });
  it("draws Daniel's board: questions with Answer, the decided report by Daniel, the reporter unnamed", async () => {
    const out = await draw("daniel");
    expect(out).toContain("Unanswered first");
    expect(out).toContain("When do we use &quot;would you mind&quot; + -ing?");
    expect(out).toContain("Omar Benali");
    expect(out).toContain("by Daniel");
    expect(out).not.toContain("Chiara Bianchi");
    expect(out).toContain("Who reported a post is never shown to its author.");
  });
  it("Kofi (E9k): reports about his posts go to the lead teacher; the assistant is sent to the teachers", async () => {
    expect(await draw("kofi")).toContain("Reports about your posts go to the course&#x27;s lead teacher, not to you.");
    expect(await draw("leonor")).toContain("Reports go to the class&#x27;s teachers.");
    expect(await draw("rui")).toContain("Discussion is for the course");
  });
});

describe("E9's writes", () => {
  it("the teacher answers Mei Lin: the answer under it, signed by him; the question leaves the list", async () => {
    const port = sampleStaff("daniel");
    let d = await loadDiscussion(port);
    const mei = unanswered(d, port.me())[0]!;
    await expect(answer(port, mei, "  ", nowOf(port), t)).rejects.toThrow("Write the answer");
    expect(await answer(port, mei, "After verbs like mind, use -ing.", nowOf(port), t)).toMatchObject({ parent_id: mei["id"], staff_author: "daniel", course_id: mei["course_id"] });
    d = await loadDiscussion(port);
    expect(unanswered(d, port.me()).map((p) => p["id"])).not.toContain(mei["id"]);
  });
  it("the assistant answers too (Leonor)", async () => {
    const port = sampleStaff("leonor");
    const d = await loadDiscussion(port);
    expect(await answer(port, unanswered(d, port.me())[0]!, "Yes, it is fine.", nowOf(port), t)).toMatchObject({ staff_author: "leonor" });
  });
  it("a decision needs the author's reason unless kept, and is made once", async () => {
    const port = sampleStaff("daniel");
    const d = await loadDiscussion(port);
    const open = { id: 50, post_id: unanswered(d, port.me())[1]!["id"], reporter_id: 1, reason: "off_topic", state: "open" };
    await expect(decide(port, d, open, "hidden", "  ", t)).rejects.toThrow("Pick the reason");
    await expect(decide(port, d, { ...open, state: "decided" }, "kept", "", t)).rejects.toThrow("already decided");
  });
  it("the head decides a report end to end on the head's own sample", async () => {
    const port = sampleStaff("head");
    const report = await port.create("reports", { post_id: 3, reporter_id: 1, reason: "rude", state: "open" });
    const d = await loadDiscussion(port);
    const open = reportsOf(d, port.me()).open;
    expect(open.map((r) => r["id"])).toEqual([report["id"]]);
    const made = await decide(port, d, open[0]!, "hidden", "Unkind or rude", t);
    expect(made).toMatchObject({ decision: "hidden", reason: "Unkind or rude", decided_by: "ines" });
    const after = await loadDiscussion(port);
    expect(after.posts.find((p) => p["id"] === 3)!["hidden"]).toBe(true);
    expect(after.reports.find((r) => r["id"] === report["id"])!["state"]).toBe("decided");
    // Kept: the post stays.
    const r2 = await port.create("reports", { post_id: 4, reporter_id: 1, reason: "other", state: "open" });
    await decide(port, await loadDiscussion(port), { ...r2 }, "kept", "", t);
    expect((await loadDiscussion(port)).posts.find((p) => p["id"] === 4)!["hidden"]).toBe(false);
  });
  it("the assistant and the instructor may not decide a report", async () => {
    await expect(sampleStaff("leonor").create("report_decisions", { report_id: 1, decision: "kept" })).rejects.toThrow("may not");
    await expect(sampleStaff("kofi").update("reports", 1, { state: "decided" })).rejects.toThrow("may not");
  });
});
