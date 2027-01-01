/**
 * O11 Set-up: each step saved as it is left, as the owner and refused to anyone else; the boards drawn (step 1's
 * kinds, step 2's details with D15's age default, step 5's shapes).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import SetUp, { ageDefault, currencyStays, saveStep, type StepInput } from "./SetUp.tsx";

const t = translator("en-US");
const input = (over: Partial<StepInput> = {}): StepInput => ({
  parts: { creator: true, academy: true, school: true },
  form: { name: "Tessera Languages", country: "PT", zone: "Europe/Lisbon", currency: "EUR", minimumAge: "16", ageOfMajority: "18", signUp: "anybody" },
  course: { title: "Business English Emails", kind: "recorded", way: "paid" },
  settings: null,
  made: null,
  ...over,
});

describe("O11 saving", () => {
  it("D15: 16 in the EU, 13 in the US and the UK, nothing claimed elsewhere", () => {
    expect([ageDefault("PT"), ageDefault("DE"), ageDefault("GB"), ageDefault("US"), ageDefault("JP")]).toEqual([16, 16, 13, 13, null]);
  });
  it("step 1 switches the parts the owner changed, and refuses none at all", async () => {
    const port = sampleStaff("ines");
    await expect(saveStep(port, 1, input({ parts: { creator: false, academy: false, school: false } }), t)).rejects.toThrow("Pick at least one kind of school.");
    await saveStep(port, 1, input({ parts: { creator: true, academy: true, school: false } }), t);
    expect(port.modules()).toEqual({ creator: true, academy: true, school: false });
  });
  it("step 2 writes the school's settings row", async () => {
    const port = sampleStaff("ines");
    const [row] = await port.rows("settings");
    await saveStep(port, 2, input({ settings: row!, form: { ...input().form, name: "Tessera Lisboa", minimumAge: "14" } }), t);
    expect((await port.rows("settings"))[0]).toMatchObject({ school_name: "Tessera Lisboa", minimum_age: 14, country: "PT", zone: "Europe/Lisbon" });
    await expect(saveStep(port, 2, input({ settings: row!, form: { ...input().form, name: " " } }), t)).rejects.toThrow("Give your school a name.");
  });
  it("step 2 writes a school's first settings, with the release hour they need", async () => {
    const port = sampleStaff("ines");
    for (const r of await port.rows("settings")) await port.remove("settings", r["id"]);
    await saveStep(port, 2, input({ settings: {} }), t);
    expect(await port.rows("settings")).toMatchObject([{ school_name: "Tessera Languages", currency: "EUR", release_time: "07:00" }]);
    // Back, and Next again: the page still holds no settings, and the row that is there now is written.
    await saveStep(port, 2, input({ settings: {} }), t);
    expect(await port.rows("settings")).toHaveLength(1);
  });
  it("step 2 keeps the currency while memberships are paid in it, are being signed up for or have lapsed", async () => {
    for (const status of ["pending", "trial", "active", "past_due", "lapsed", "paused", "ending", "ended"]) {
      const port = sampleStaff("ines");
      const [row] = await port.rows("settings");
      for (const m of await port.rows("memberships")) await port.remove("memberships", m["id"]);
      await port.create("memberships", { status });
      // What the page read when it was opened doesn't count: the settings are read anew.
      const saved = saveStep(port, 2, input({ settings: { ...row!, currency: "GBP" }, form: { ...input().form, name: "Tessera London", currency: "GBP" } }), t);
      if (status === "ended") await saved;
      else await expect(saved, status).rejects.toThrow("Memberships or courses in parts are paid in EUR now, or somebody is signing up for one. So it stays EUR.");
      expect((await port.rows("settings"))[0], status).toMatchObject(status === "ended" ? { currency: "GBP", school_name: "Tessera London" } : { currency: "EUR", school_name: row!["school_name"] });
    }
  });
  it("what is no currency's code can be replaced at any time", async () => {
    const port = sampleStaff("ines");
    const [row] = await port.rows("settings");
    await port.update("settings", row!["id"], { currency: "€" });
    expect(await currencyStays(port, (await port.rows("settings"))[0]!)).toBe(false);
    await saveStep(port, 2, input({ settings: row! }), t);
    expect((await port.rows("settings"))[0]!["currency"]).toBe("EUR");
    expect(await currencyStays(port, (await port.rows("settings"))[0]!)).toBe(true);
  });
  it("step 3 makes the first course: paid gets a draft offer, free signs up free, given neither", async () => {
    for (const way of ["paid", "free", "given"] as const) {
      const port = sampleStaff("ines");
      const before = { courses: (await port.rows("courses")).length, offers: (await port.rows("offers")).length };
      expect(await saveStep(port, 3, input({ course: { title: `First ${way}`, kind: "live_online", way } }), t)).toEqual({ made: `First ${way}` });
      const course = (await port.rows("courses")).at(-1)!;
      expect(course).toMatchObject({ title: `First ${way}`, kind: "live_online", free_signup: way === "free" });
      const offers = await port.rows("offers");
      expect(offers.length - before.offers).toBe(way === "paid" ? 1 : 0);
      if (way === "paid") expect(offers.at(-1)).toMatchObject({ course_id: course["id"], state: "draft", price: 0 });
      expect((await port.rows("courses")).length - before.courses).toBe(1);
    }
  });
  it("step 3 makes no second course once there is one", async () => {
    const port = sampleStaff("ines");
    const n = (await port.rows("courses")).length;
    expect(await saveStep(port, 3, input({ made: "Business English Emails" }), t)).toEqual({});
    expect((await port.rows("courses")).length).toBe(n);
  });
  it("is the owner's alone: the head and the office are refused", async () => {
    for (const who of ["head", "rui"] as const) {
      const port = sampleStaff(who);
      await expect(saveStep(port, 1, input({ parts: { creator: true, academy: false, school: true } }), t)).rejects.toThrow();
      const [row] = await port.rows("settings");
      await expect(saveStep(port, 2, input({ settings: row! }), t)).rejects.toThrow();
    }
  });
});

const draw = (start: number, persona: "ines" = "ines", stays = false) => {
  const port = sampleStaff(persona);
  staff.set({ port, school: "Tessera Languages" });
  return renderToStaticMarkup(
    <I18nProvider>
      <SetUp port={port} start={start} preload={{ settings: { id: 1, school_name: "Tessera Languages", country: "PT", zone: "Europe/Lisbon", currency: "EUR", minimum_age: 16, age_of_majority: 18 }, courses: [], stays }} />
    </I18nProvider>,
  );
};

describe("O11 boards", () => {
  it("step 1: the five steps, the three kinds, the school in the picker", () => {
    const out = draw(1);
    for (const s of ["Kind of school", "Your school", "First course", "Payments", "Done", "Which kinds of school do you run?", "Creator", "Academy", "School", "Tessera Languages"]) expect(out).toContain(s);
    expect(out).toContain('aria-current="step"');
    expect(out).not.toContain(">Back<");
    expect(out).toContain(">Next<");
  });
  it("step 2: the details, with Portugal's default age", () => {
    const out = draw(2);
    expect(out).toContain('value="Tessera Languages"');
    expect(out).toContain("Portugal’s default for signing up alone: 16.");
    expect(out).toContain(">Back<");
  });
  it("step 2: a currency that is paid in is shown and can't be changed", () => {
    expect(draw(2)).toMatch(/<select id="[^"]*-cu" class="in"><option selected="">EUR/);
    const held = draw(2, "ines", true);
    expect(held).toMatch(/<select id="[^"]*-cu" class="in" disabled="" aria-describedby="[^"]*-cu-h"/);
    expect(held).toContain("So it stays EUR.");
  });
  it("step 3 and 4: the course's ways in, and Studio or none", () => {
    expect(draw(3)).toContain("Given by the school");
    expect(draw(4)).toContain("Connect Stripe or PayPal in Studio");
  });
  it("step 5: ready, the shapes it turns on, Add sample data and Open Today", () => {
    const out = draw(5);
    for (const s of ["Your school is ready", "Memberships, credits, bundles", "Terms, guardians, report cards", "Add sample data", "Open Today"]) expect(out).toContain(s);
    expect(out).not.toContain(">Next<");
  });
});
