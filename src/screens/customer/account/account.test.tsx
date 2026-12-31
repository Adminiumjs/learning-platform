import { detailsOf } from "../../../app/AccountRoutes.tsx";
import { billingOf } from "../../../lib/billing.ts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { moneyTabOf } from "../../../app/AccountRoutes.tsx";
import { SAMPLE_DEVICES, sampleRows, sampleSource } from "../../../data/sampleSource.ts";
import { schoolOf } from "../../../data/schoolRow.ts";
import { I18nProvider } from "../../../i18n/index.tsx";
import Account, { EraseNotYet } from "./Account.tsx";
import Money, { WithdrawalNote, WithdrawMembershipSheet, type MemberCard, type OpenMembership } from "./Money.tsx";
import Referrals from "./Referrals.tsx";
import Team from "./Team.tsx";

const rows = sampleRows();
const school = schoolOf(rows["settings"]![0]!);
const nop = () => undefined;
const html = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);
const text = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const as = (email: string) => sampleSource({ as: email });

describe("S20: account", () => {
  it("Joana sees Paulo's request to accept and André's link she ended", async () => {
    const joana = as("joana.pires@example.com");
    const links = await joana.guardianLinks();
    expect(links.map((l) => [l.name, l.state, l.endedByMe])).toEqual([
      ["Paulo Pires", "asked", false],
      ["André Pires", "ended", true],
    ]);
    const out = text(html(<Account zone={school.zone} me={(await joana.me())!} applications={[]} links={links} devices={SAMPLE_DEVICES} canDownload saving={false} onSave={nop} onAnswer={nop} onEnd={nop} onMoney={nop} onSignOutEverywhere={nop} onDownload={nop} onErase={nop} />));
    expect(out).toContain("Paulo Pires wants to follow your learning");
    expect(out).toContain("AcceptDecline");
    expect(out).toContain("Ended by you,");
    expect(out).toContain("Download my data");
    expect(out).toContain("Sign out everywhere");
  });
  it("accepting moves the link on; ending it ends it", async () => {
    const joana = as("joana.pires@example.com");
    const [paulo] = await joana.guardianLinks();
    await joana.answerGuardian(paulo!.id, true);
    expect((await joana.guardianLinks())[0]!.state).not.toBe("asked");
    await joana.endGuardian(paulo!.id);
    expect((await joana.guardianLinks())[0]!.state).toBe("ended");
  });
  it("Leo, a minor, sees his office-confirmed link and no End button", async () => {
    const leo = as("leo.santos@example.com");
    const links = await leo.guardianLinks();
    expect(links.map((l) => [l.name, l.state, l.byOffice])).toEqual([["Carla Santos", "active", true]]);
    const out = text(html(<Account zone={school.zone} me={(await leo.me())!} applications={[]} links={links} devices={null} canDownload={false} saving={false} onSave={nop} onAnswer={nop} onEnd={nop} onMoney={nop} onSignOutEverywhere={nop} onDownload={nop} onErase={nop} />));
    expect(out).toContain("confirmed by the office");
    expect(out).toContain("Ask the office to change this.");
    expect(out).not.toContain(">End<");
    expect(out).not.toContain("Download my data");
  });
  it("my data is my own rows, and forgetting me signs me out", async () => {
    const aylin = as("aylin.demir@example.com");
    const data = JSON.parse(await (await aylin.myData()).blob.text()) as Record<string, unknown[]>;
    expect(Object.keys(data)).toContain("purchases");
    // Her membership runs: she cancels it first.
    await expect(aylin.forgetMe()).rejects.toMatchObject({ paying: { reason: "running" } });
    expect(await aylin.me()).not.toBeNull();
    await aylin.cancelMembership("m1", "en-US");
    await aylin.forgetMe();
    expect(await aylin.me()).toBeNull();
  });
  it("why an account can't be erased yet: the sentence for each reason, its day, and the way to the membership", () => {
    const said = (why: Parameters<typeof EraseNotYet>[0]["why"]) => text(html(<EraseNotYet why={why} zone="Europe/Lisbon" looking={false} onKeep={nop} onMembership={nop} onRetry={nop} />));
    expect(said({ reason: "running", until: null })).toContain("You still pay for a membership. Cancel it first, then erase your account.");
    expect(said({ reason: "running", until: null })).toContain("See your membership");
    expect(said({ reason: "ends-later", until: "2027-04-03T10:00:00.000Z" })).toContain("cancelled and paid until 3 Apr 2027.");
    expect(said({ reason: "starting", until: null })).toContain("Finish it, or try again tomorrow.");
    expect(said({ reason: "starting", until: "2027-04-03T10:00:00.000Z" })).toContain("try again after 3 Apr 2027, 11:00.");
    const unread = said("unread");
    expect(unread).toContain("nothing was erased");
    expect(unread).toContain("Try again");
    expect(unread).not.toContain("See your membership");
  });
});

describe("S20m: account · money", () => {
  const card = async (): Promise<MemberCard> => {
    const aylin = as("aylin.demir@example.com");
    const [m] = await aylin.memberships();
    return { membership: m!, planName: "Pick 3", price: 12, credits: 3, opened: [{ title: "Business English Emails", done: 3, of: 12 }], plans: [] };
  };
  it("Aylin's purchases: B1 in parts with the next part due, A1 finished", async () => {
    const bought = await as("aylin.demir@example.com").purchases();
    expect(bought.map((p) => [p.title, p.partsPaid, p.parts, p.nextPartOn?.slice(0, 10) ?? null, p.finished])).toEqual([
      ["Portuguese for Newcomers (A1)", 1, 1, null, true],
      ["B1 Evenings — Term 1", 2, 3, "2026-11-13", false],
    ]);
    const out = text(html(<Money billing={null} onBilling={() => undefined} onOpenInvoice={() => undefined} zone={school.zone} currency={school.currency} school={school.name} keepYears={school.keepYears} name="Aylin Demir" tab="purchases" purchases={bought} withdrawals={[]} member={await card()} invoices={[]} canWithdraw sending={false} onTab={nop} onCancel={nop} onUndo={nop} onChange={nop} onCard={nop} onWithdraw={nop} />));
    expect(out).toContain("part 2 of 3");
    expect(out).toContain("Finished");
    expect(out).toContain("Membership · Pick 3");
    expect(out).toContain("2 of 3 credits left");
    expect(out).toContain("Cancel online at any time.");
  });
  it("a second membership has its own card and Cancel", async () => {
    const mine = await card();
    const second: MemberCard = { ...mine, planName: "Library", opened: [], membership: { ...mine.membership, id: "m2" } };
    const out = html(<Money billing={null} onBilling={() => undefined} onOpenInvoice={() => undefined} zone={school.zone} currency={school.currency} school={school.name} keepYears={school.keepYears} name="Aylin Demir" tab="membership" purchases={[]} withdrawals={[]} member={mine} others={[second]} invoices={[]} canWithdraw sending={false} onTab={nop} onCancel={nop} onUndo={nop} onChange={nop} onCard={nop} onWithdraw={nop} />);
    expect(text(out)).toContain("Membership · Library");
    expect(out.match(/>Cancel</g)).toHaveLength(2);
  });
  it("an invoice the school declared void says so: nothing due, nothing paused, its paper still there", () => {
    const one = { id: "7", no: "INV-0007", what: "Term 1 fee", amount: 90, due: "2026-09-01", paid: null, balance: 90, pauses: true };
    const drawn = (state: "void" | "due") => text(html(<Money billing={null} onBilling={() => undefined} onOpenInvoice={() => undefined} zone={school.zone} currency={school.currency} school={school.name} keepYears={school.keepYears} name="Aylin Demir" tab="invoices" purchases={[]} withdrawals={[]} member={null} invoices={[{ ...one, state }]} canWithdraw sending={false} onTab={nop} onCancel={nop} onUndo={nop} onChange={nop} onCard={nop} onWithdraw={nop} />));
    expect(drawn("due")).toMatch(/Due .*2026|Due \w/);
    expect(drawn("void")).toContain("Void");
    expect(drawn("void")).toContain("Open invoice");
    expect(drawn("void")).not.toMatch(/Due|paused|Paused|pauses/);
  });
  it("nobody under age is asked for a company or an address", async () => {
    const asked = { billing: async () => billingOf({}) };
    expect(await detailsOf(asked, { minor: true })).toBeNull();
    expect(await detailsOf(asked, { minor: false })).toMatchObject({ business: false });
  });
  it("cancel, undo and change plan on the sample", async () => {
    const aylin = as("aylin.demir@example.com");
    const [m] = await aylin.memberships();
    expect(m!.can).toMatchObject({ cancel: true, undo: false });
    await aylin.cancelMembership(m!.id, "en-US");
    const [ending] = await aylin.memberships();
    expect([ending!.ending, ending!.can.undo]).toEqual([true, true]);
    await aylin.undoCancel(m!.id);
    expect((await aylin.memberships())[0]!.ending).toBe(false);
    await aylin.changePlan(m!.id, "1");
    expect((await aylin.memberships())[0]!.nextPlanId).toBe("1");
  });
  it("a membership inside its 14 days is listed to withdraw from, and the sheet says the days used are paid", async () => {
    const open: OpenMembership = { id: "m1", planName: "Pick 3", until: "2026-10-15T08:00:00.000Z", back: "days" };
    const card1 = await card();
    const drawn = (openMemberships: OpenMembership[]) =>
      text(html(<Money billing={null} onBilling={() => undefined} onOpenInvoice={() => undefined} zone={school.zone} currency={school.currency} school={school.name} keepYears={school.keepYears} name="Aylin Demir" tab="withdraw" purchases={[]} withdrawals={[]} member={card1} openMemberships={openMemberships} invoices={[]} canWithdraw sending={false} onTab={nop} onCancel={nop} onUndo={nop} onChange={nop} onCard={nop} onWithdraw={nop} />));
    expect(drawn([open])).toContain("Withdraw from the membership");
    expect(drawn([open])).not.toContain("inside its 14 days now");
    expect(drawn([])).toContain("None of your purchases or memberships is inside its 14 days now.");
    const sheet = (back: OpenMembership["back"]) => text(html(<WithdrawMembershipSheet membership={{ ...open, back }} sending={false} onKeep={nop} onWithdraw={nop} />));
    expect(sheet("days")).toContain("What you paid for the days not used comes back within 14 days");
    expect(sheet("days")).toContain("If you did not ask to start at once, all of it comes back.");
    expect(sheet("renewal")).not.toContain("all of it comes back");
    expect(sheet("all")).toContain("All you paid comes back within 14 days");
    // One already ended closes nothing any more: only the money is said.
    const over = text(html(<WithdrawMembershipSheet membership={{ ...open, back: "days", over: true }} sending={false} onKeep={nop} onWithdraw={nop} />));
    expect(over).toContain("Your membership has already ended. If something you paid is still due to you");
    expect(over).not.toContain("ends now");
  });
  it("Hugo has not started, so his purchase can be withdrawn in full", async () => {
    const hugo = as("hugo.martins@example.com");
    const open = (await hugo.purchases()).filter((p) => p.withdrawUntil !== null);
    expect(open).toHaveLength(1);
    const w = await hugo.withdraw(open[0]!.id);
    expect(w.state).toBe("received");
    expect((await hugo.purchases()).filter((p) => p.withdrawUntil !== null)).toHaveLength(0);
    expect(await hugo.withdrawals()).toHaveLength(1);
  });
  it("Grace is refunded; Bruno pays for the sessions held", async () => {
    const [grace] = await as("grace.kim@example.com").withdrawals();
    expect(text(html(<WithdrawalNote zone={school.zone} currency={school.currency} w={grace!} />))).toContain("refunded");
    const [bruno] = await as("bruno.teixeira@example.com").withdrawals();
    const out = text(html(<WithdrawalNote zone={school.zone} currency={school.currency} w={bruno!} />));
    expect(out).toContain("you pay for the sessions held: 2 of 26");
    expect(out).toContain("Kept for 2 sessions");
  });
  it("a tab comes from the path, else Purchases", () => {
    expect([moneyTabOf("membership"), moneyTabOf("withdraw"), moneyTabOf(null), moneyTabOf("x")]).toEqual(["membership", "withdraw", "purchases", "purchases"]);
  });
});

describe("S21 team and S23 referrals", () => {
  it("Nuno's seats: 7 used, 1 invite pending, 2 free; addresses masked", async () => {
    const nuno = as("nuno.alves@example.com");
    expect(await nuno.accountRoles()).toMatchObject({ team: true });
    const team = (await nuno.team())!;
    const out = text(html(<Team zone={school.zone} team={team} sending={false} onInvite={nop} onRemove={nop} />));
    expect(out).toContain("7 used · 1 invite pending · 2 free");
    expect(out).toContain("Cancel invite");
    expect(out).toContain("You don't see their marks or answers.");
    expect(out).not.toMatch(/\b[a-z]{2,}\.[a-z]+@example\.com/);
  });
  it("inviting and removing change the seats", async () => {
    const nuno = as("nuno.alves@example.com");
    await nuno.inviteSeat("new.person@example.com");
    const after = (await nuno.team())!;
    expect(after.invites.length).toBe(2);
    await nuno.removeSeat(after.holders[0]!.id);
    expect((await nuno.team())!.holders.length).toBe(6);
  });
  it("Ella's link and lines: a sale with its course, her own purchase earns nothing", async () => {
    const ella = as("ella.fischer@example.com");
    expect(await ella.accountRoles()).toMatchObject({ affiliate: true });
    const view = (await ella.referrals())!;
    expect(view.lines.map((l) => [l.own, l.amount])).toEqual([
      [false, 9.59],
      [true, 0],
    ]);
    const out = text(html(<Referrals zone={school.zone} currency={school.currency} name="Ella Fischer" view={view} canTax={false} onCopy={nop} onTax={nop} />));
    expect(out).toContain("A sale of Business English Emails");
    expect(out).toContain("You never see who bought.");
    expect(out).toContain("came from Ella's page");
  });
  it("Aylin has no seats and no link", async () => {
    expect(await as("aylin.demir@example.com").accountRoles()).toEqual({ team: false, affiliate: false });
  });
});
