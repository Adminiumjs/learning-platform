/**
 * O6's affiliates card on the sample: Ella (active, 20%, one sale credited, her own purchase refused), as finance;
 * approve, pause, resume, end, a rate of her own; who may not; never a buyer's name.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import { affiliateLines, AffiliatesCard, loadAffiliates, moveAffiliate, setRate } from "./Affiliates.tsx";

const t = translator("en-US");

describe("affiliates", () => {
  it("Ella: active, 20%, one sale, her own purchase without commission", async () => {
    const d = await loadAffiliates(sampleStaff("beatriz"));
    const [ella] = affiliateLines(d);
    expect(ella).toMatchObject({ name: "Ella Fischer", state: "active", rate: 20, ownRate: true, bought: 1, refused: 1 });
  });
  it("pause, resume, end; a move a status does not have is refused", async () => {
    const port = sampleStaff("beatriz");
    let d = await loadAffiliates(port);
    const row = d.affiliates[0]!;
    expect((await moveAffiliate(port, row, "pause", t))["state"]).toBe("paused");
    d = await loadAffiliates(port);
    await expect(moveAffiliate(port, d.affiliates[0]!, "approve", t)).rejects.toThrow("Not from this status.");
    expect((await moveAffiliate(port, d.affiliates[0]!, "resume", t))["state"]).toBe("active");
    expect((await moveAffiliate(port, d.affiliates[0]!, "end", t))["state"]).toBe("ended");
  });
  it("a rate of her own, or the school's", async () => {
    const port = sampleStaff("beatriz");
    const d = await loadAffiliates(port);
    expect((await setRate(port, d.affiliates[0]!, "12.5", t))["rate"]).toBe(12.5);
    await expect(setRate(port, d.affiliates[0]!, "95", t)).rejects.toThrow("A rate from 0.01 to 90%");
    expect((await setRate(port, d.affiliates[0]!, "", t))["rate"]).toBeNull();
    expect(affiliateLines(await loadAffiliates(port))[0]).toMatchObject({ rate: 20, ownRate: false });
  });
  it("a teacher may not move one", async () => {
    const d = await loadAffiliates(sampleStaff("beatriz"));
    await expect(moveAffiliate(sampleStaff("daniel"), d.affiliates[0]!, "pause", t)).rejects.toThrow();
  });
});

describe("the card", () => {
  it("finance sees Ella's line and the moves; no buyer's name anywhere", async () => {
    const port = sampleStaff("beatriz");
    staff.set({ port, school: "Tessera Languages" });
    const d = await loadAffiliates(port);
    const out = renderToStaticMarkup(
      <I18nProvider>
        <AffiliatesCard port={port} d={d} onDone={() => undefined} />
      </I18nProvider>,
    );
    for (const s of ["Affiliates", "Ella Fischer", "Active", "20%", "1 without commission", "Pause", "End", "Rate", "You never see who bought."]) expect(out).toContain(s);
    expect(out).not.toContain("Hugo");
  });
});

describe("affiliates on the Earnings ledger", () => {
  it("a sale through a link is credited on Earnings: the payment hands its referrer's code, and Earnings writes the line (the Earnings contract's LA54 case)", async () => {
    const { PAYMENTS } = await import("../../manifest/tables/money.ts");
    const sale = (PAYMENTS.postings ?? []).find((p) => p["id"] === "sale") as { map: Record<string, string> };
    expect(sale.map["code"]).toBe("referral_code");
  });
  it("a refund inside the hold takes the line back as refused, after it is payable as a refund (Earnings' `event` on a dated money event; LA55)", async () => {
    const { MONEY_EVENTS } = await import("../../manifest/tables/money.ts");
    expect((MONEY_EVENTS.postings ?? []).map((p) => p["id"])).toEqual(["event", "member-event"]);
  });
  it.todo(
    "the visitor's /r/<code> click kept on the server with its consent (`referral-click`): an app-side anonymous create can keep it, by the link's code (`linkBy` on the affiliate's unique code); not built",
  );
});
