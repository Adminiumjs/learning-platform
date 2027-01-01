/**
 * O9 School settings: the form's patch (only what changed, checked against the school's rules), the owner's save and
 * its Undo on the sample, and the board (both cards, the record classes, the German notice).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { RECORD_CLASSES } from "../../manifest/record-classes.ts";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import Settings, { formOf, patchOf } from "./Settings.tsx";

const t = translator("en-US");
const row = async () => (await sampleStaff("ines").rows("settings"))[0]!;

describe("O9 saving", () => {
  it("patches only what changed", async () => {
    const r = await row();
    const form = formOf(r);
    expect(patchOf(r, form, t)).toEqual({ patch: {}, problem: null });
    expect(patchOf(r, { ...form, academy_pass: "65", release_day: "tue", fernusg_notice: true }, t)).toEqual({ patch: { academy_pass: 65, release_day: "tue", fernusg_notice: true }, problem: null });
  });
  it("holds Q20's limits, the scales' ranges, and the ages' order", async () => {
    const form = formOf(await row());
    const r = await row();
    expect(patchOf(r, { ...form, keep_signed_in_days: "31" }, t).problem).toBe("Days kept signed in: a whole number from 1 to 30.");
    expect(patchOf(r, { ...form, idle_days: "8" }, t).problem).toBe("Days without a visit: a whole number from 1 to 7.");
    expect(patchOf(r, { ...form, recordings_keep_days: "400" }, t).problem).toBe("Days a recording is kept: a whole number from 1 to 365.");
    expect(patchOf(r, { ...form, recordings_keep_days: "30" }, t).patch).toEqual({ recordings_keep_days: 30 });
    // T18 affiliates (D49): the switch, a rate to the cent, a hold never under the 14-day withdrawal period.
    expect(form.affiliates_on).toBe(true);
    expect(patchOf(r, { ...form, affiliates_on: false, affiliate_rate: "12.5", affiliate_hold_days: "45" }, t).patch).toEqual({ affiliates_on: false, affiliate_rate: 12.5, affiliate_hold_days: 45 });
    expect(patchOf(r, { ...form, affiliate_hold_days: "7" }, t).problem).toBe("Days before a commission is payable: a whole number from 14 to 180.");
    expect(patchOf(r, { ...form, affiliate_rate: "95" }, t).problem).toBe("Affiliate commission: from 0.01 to 90%, to the cent.");
    expect(patchOf(r, { ...form, school_pass: "21" }, t).problem).toBe("School pass mark: a whole number from 0 to 20.");
    expect(patchOf(r, { ...form, minimum_age: "19" }, t).problem).toBe("The minimum age can’t be over the age of majority.");
    expect(patchOf(r, { ...form, school_name: "  " }, t).problem).toBe("Give your school a name.");
  });
  it("the sample holds the comp's pass marks", async () => {
    expect(await row()).toMatchObject({ academy_pass: 60, school_pass: 10, grace_days: 0, keep_signed_in_days: 30, idle_days: 7, keep_years: 5 });
  });
  it("the owner writes it; the head may not", async () => {
    const port = sampleStaff("ines");
    const r = (await port.rows("settings"))[0]!;
    await port.update("settings", r["id"], patchOf(r, { ...formOf(r), grace_days: "2" }, t).patch);
    expect((await port.rows("settings"))[0]!["grace_days"]).toBe(2);
    await expect(sampleStaff("head").update("settings", r["id"], { grace_days: 3 })).rejects.toThrow();
  });
});

const draw = async (over: Record<string, unknown> = {}) => {
  const port = sampleStaff("ines");
  staff.set({ port, school: "Tessera Languages" });
  return renderToStaticMarkup(
    <I18nProvider>
      <Settings port={port} preload={{ ...(await row()), ...over }} />
    </I18nProvider>,
  );
};

describe("O9 board", () => {
  it("draws both cards, as the comp", async () => {
    const out = await draw();
    for (const s of ["Details", "Age", "Grading scales", "Release day", "Grace after a due date", "Keeping records", "Sign-in", "Video players", "Keep purchases for at least", "Shape", "Change the shape", "Somebody who answers that they are younger can’t make or use an account, and what they typed isn’t kept."]) expect(out).toContain(s);
    expect(out).toContain('value="60"');
    expect(out).toContain("Creator · Academy · School");
    for (const c of RECORD_CLASSES) expect(out).toContain(c.label["en-US"]!.replace(/'/g, "&#x27;"));
    expect(out).not.toContain("FernUSG");
  });
  it("a German school gets the FernUSG notice and its switch (O9s)", async () => {
    const out = await draw({ country: "DE" });
    expect(out).toContain("FernUSG.");
    expect(out).toContain("Show the distance-learning notice");
  });
  it("names the currency, and where it is changed", async () => {
    expect((await draw()).replace(/<!-- -->/g, "")).toMatch(/Currency: EUR · <a href="#set-up">Change it in Set up your school<\/a>/);
  });
  it("Save waits for a change", async () => {
    expect(await draw()).toMatch(/<button[^>]*disabled=""[^>]*><span>Save changes/);
  });
});
