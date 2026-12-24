/**
 * O12 on the sample: three withdrawals sent by form. Whose address it is, what is meant, the money due back and its day;
 * the head takes the purchase back, the office ticks it off, a teacher sees nothing.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import { sampleStaff, type Persona } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import Notices, { dueOf, finish, loadNotices, mayTakeBack, meant, owed, sorted, takeBack } from "./Notices.tsx";

const draw = async (persona: Persona, open: string | null = null) => {
  const port = sampleStaff(persona);
  staff.set({ port, school: "Tessera Languages" });
  return renderToStaticMarkup(
    <I18nProvider>
      <Notices port={port} preload={await loadNotices(port)} open={open} />
    </I18nProvider>,
  ).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
};

describe("withdrawals sent by form", () => {
  it("those waiting come first, the longest wait on top; money is due 14 days after the day it arrived", async () => {
    const d = await loadNotices(sampleStaff("beatriz"));
    const { waiting, dealt } = sorted(d.notices);
    expect([waiting.map((n) => n["name"]), dealt.map((n) => n["name"])]).toEqual([["Hugo Martins", "H. Example"], ["Grace Kim"]]);
    expect(dueOf(waiting[0]!, "Europe/Lisbon")).toBe("2026-10-26");
    // 23:30 UTC on the 12th is the 13th in Lisbon.
    expect(dueOf({ received_at: "2026-10-12T23:30:00.000Z" }, "Europe/Lisbon")).toBe("2026-10-27");
  });
  it("finds what somebody bought by their address in any case, or by the number typed; an unknown address finds nobody", async () => {
    const d = await loadNotices(sampleStaff("beatriz"));
    const { waiting } = sorted(d.notices);
    const hugo = meant(d, { ...waiting[0]!, email: String(waiting[0]!["email"]).toUpperCase() });
    expect(hugo.person?.["name"]).toBe("Hugo Martins");
    expect(hugo.purchases).toHaveLength(1);
    expect(meant(d, waiting[1]!)).toMatchObject({ person: null, purchases: [], memberships: [] });
    const numbered = { ...d, purchases: d.purchases.map((p, i) => (i === 0 ? { ...p, ref: "PU-ABC234" } : p)) };
    expect(meant(numbered, { ...waiting[1]!, order_ref: "my course, pu-abc234" }).purchases.map((p) => p["ref"])).toEqual(["PU-ABC234"]);
  });
  it("says what goes back: the price, or what is paid so far in parts, less what the school keeps", () => {
    expect(owed({ state: "paid", price: 59, kept: 0 })).toEqual({ back: 59, kept: 0 });
    expect(owed({ state: "paid", price: "240.00", kept: "60.00" })).toEqual({ back: 180, kept: 60 });
    expect(owed({ state: "part_paid", price: 240, paid: 80, kept: 100 })).toEqual({ back: 0, kept: 80 });
  });
  it("the head takes the purchase back and ticks it off; finance and the office are told who does", async () => {
    expect((["head", "ines", "beatriz", "rui"] as const).map((p) => mayTakeBack(sampleStaff(p)))).toEqual([true, true, false, false]);
    const port = sampleStaff("head");
    let d = await loadNotices(port);
    const n = sorted(d.notices).waiting[0]!;
    const purchase = meant(d, n).purchases[0]!;
    await takeBack(port, n, purchase);
    await finish(port, n, " Paid back by card. ", purchase);
    d = await loadNotices(port);
    expect(d.purchases.find((p) => p["id"] === purchase["id"])!["state"]).toBe("withdrawn");
    expect(d.notices.find((x) => x["id"] === n["id"])).toMatchObject({ checked: true, order_id: purchase["id"], staff_note: "Paid back by card." });
  });
  it("the office ticks one off but takes no purchase back; a teacher reads none", async () => {
    const port = sampleStaff("rui");
    const d = await loadNotices(port);
    const n = sorted(d.notices).waiting[0]!;
    await expect(port.update("purchases", meant(d, n).purchases[0]!["id"], { state: "withdrawn" })).rejects.toThrow();
    await finish(port, n, "", null);
    expect(sorted((await loadNotices(port)).notices).waiting).toHaveLength(1);
    await expect(sampleStaff("daniel").rows("withdrawal_notices")).rejects.toThrow();
  });
  it("draws the list and one opened, with what each may do", async () => {
    const list = await draw("rui");
    for (const s of ["Withdrawals sent by form", "To deal with", "Hugo Martins", "Mon 26 Oct", "Dealt with", "Grace Kim"]) expect(list).toContain(s);
    const hugo = (await loadNotices(sampleStaff("rui"))).notices.find((n) => n["name"] === "Hugo Martins")!;
    const opened = await draw("rui", String(hugo["id"]));
    for (const s of ["WD-1002", "This address belongs to Hugo Martins.", "Which one is meant?", "It is dealt with"]) expect(opened).toContain(s);
    const unknown = await draw("beatriz", "3");
    expect(unknown).toContain("Nobody has this address.");
  });
});
