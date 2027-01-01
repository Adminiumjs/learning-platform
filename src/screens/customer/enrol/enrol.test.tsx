import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { catalogueOf } from "../../../data/catalogue.ts";
import { sampleCatalogueRows, sampleExtras, sampleRows, sampleSource } from "../../../data/sampleSource.ts";
import { schoolOf } from "../../../data/schoolRow.ts";
import { I18nProvider } from "../../../i18n/index.tsx";
import { digitalStartLine, serviceStartLine } from "../../../lib/startNow.ts";
import CoursePage from "../catalogue/CoursePage.tsx";
import Enrol, { type EnrolProps } from "./Enrol.tsx";
import Plans, { opensRecorded } from "./Plans.tsx";
import { enrolRest, parseEnrol } from "./route.ts";

const MEMBER_REST = { over: false, renewsAt: null, cancelTakesAt: null, nextPlanId: null, withdrawUntil: null, renewalOnly: false, can: { cancel: false, undo: false, change: false, manage: false } };

const rows = sampleRows();
const cat = catalogueOf(sampleCatalogueRows(rows), sampleExtras(rows));
const school = schoolOf(rows["settings"]![0]!);
const course = (title: string) => cat.courses.find((c) => c.title === title)!;
const nop = () => undefined;
const html = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);
const offerOf = (title: string, bundle = false) => cat.offers.find((o) => o.courseIds.includes(course(title).id) && o.bundle === bundle && !o.seats)!.id;
const enrol = (title: string, way: EnrolProps["way"], over: Partial<EnrolProps> = {}) =>
  html(
    <Enrol cat={cat} school={school} course={course(title)} way={way} me={{ minor: false }} member={undefined} places={null} guardian={null} done={null} sending={false} onEnrol={nop} onWait={nop} onCourse={nop} onPlans={nop} {...over} />,
  );

describe("nothing is sold here now", () => {
  const way = { kind: "offer", offerId: offerOf("Business English Emails") } as const;
  it("a school that takes no payments: no pay button, and whom to write to", () => {
    expect(enrol("Business English Emails", way)).toContain("Pay on the payment page");
    const out = enrol("Business English Emails", way, { pays: false });
    expect(out).not.toContain("Pay on the payment page");
    expect(out).toContain("mailto:");
    // A guardian's yes would lead to the same closed till.
    expect(enrol("Business English Emails", way, { pays: false, me: { minor: true }, guardian: { name: "Carla Santos" } })).not.toContain("Ask Carla");
  });
  it("an offer whose first day has not come says the day", () => {
    const soon = { ...cat, offers: cat.offers.map((o) => (o.id === way.offerId ? { ...o, from: "2027-03-03T09:00:00.000Z" } : o)) };
    const out = enrol("Business English Emails", way, { cat: soon });
    expect(out).toMatch(/On sale from .*3 Mar/);
    expect(out).not.toContain("Pay on the payment page");
  });
  it("a membership is no minor's to take out", () => {
    const plans = (minor: boolean) => html(<Plans cat={cat} school={school} memberships={[]} online minor={minor} sending={null} onJoin={nop} />);
    expect(plans(false)).toContain(">Join<");
    expect(plans(true)).not.toContain(">Join<");
    expect(plans(true)).toContain("for people aged 18 and over");
  });
});

describe("S5's address", () => {
  it("is one segment: the course, then the way", () => {
    for (const way of [{ kind: "offer", offerId: "7" }, { kind: "free" }, { kind: "credit" }, { kind: "membership" }, { kind: "wait" }] as const) {
      expect(parseEnrol(enrolRest("12", way))).toEqual({ courseId: "12", way });
    }
    expect(parseEnrol("12_x")).toBeNull();
    expect(parseEnrol("free")).toBeNull();
    expect(parseEnrol(null)).toBeNull();
  });
});

describe("the sample's enrolments (S5s)", () => {
  it("Aylin holds Pick 3 with 2 of 3 credits left; using one leaves 1", async () => {
    const port = sampleSource({ as: "aylin.demir@example.com" });
    const [m] = await port.memberships();
    expect(m).toMatchObject({ current: true, creditsLeft: 2 });
    expect(await port.enrol({ way: "credit", courseId: course("Meetings in English").id, membershipId: m!.id })).toEqual({ kind: "opened", courseId: course("Meetings in English").id });
    expect((await port.memberships())[0]!.creditsLeft).toBe(1);
    expect((await port.holdings()).some((h) => h.courseId === course("Meetings in English").id && h.way === "credit")).toBe(true);
  });
  it("German A2 Intensive is full with 3 waiting; joining puts Hugo on the list", async () => {
    const port = sampleSource({ as: "hugo.martins@example.com" });
    const id = course("German A2 Intensive").id;
    const places = (await port.places(id))!;
    expect(places).toMatchObject({ full: true, waiting: 3, mine: false });
    await port.joinWaitingList(id, places.classId);
    expect(await port.places(id)).toMatchObject({ waiting: 4, mine: true });
  });
  it("Leo's guardian is Carla Santos, and asking her charges nothing", async () => {
    const port = sampleSource({ as: "leo.santos@example.com" });
    expect(await port.guardian()).toEqual({ name: "Carla Santos" });
    expect(await port.enrol({ way: "guardian", offerId: offerOf("Pronunciation Lab: English sounds") })).toEqual({ kind: "asked", guardian: "Carla Santos" });
  });
  it("a purchase not started keeps 14 days to withdraw; started, none", async () => {
    const port = sampleSource({ as: "hugo.martins@example.com" });
    const kept = await port.enrol({ way: "buy", offerId: offerOf("Business English Emails"), parts: false, startNow: false });
    expect(kept).toMatchObject({ kind: "paid", amount: 59, startNow: false });
    if (kept.kind !== "paid") throw new Error();
    expect(Date.parse(kept.withdrawUntil!) - Date.parse(kept.at)).toBe(14 * 86_400_000);
    const started = await port.enrol({ way: "buy", offerId: offerOf("Business English Emails"), parts: false, startNow: true });
    expect(started).toMatchObject({ amount: 59, withdrawUntil: null });
  });
  it("a live course started at once keeps its 14 days: a service, paid for what was had", async () => {
    const port = sampleSource({ as: "hugo.martins@example.com" });
    const started = await port.enrol({ way: "buy", offerId: offerOf("B1 Evenings — Term 1"), parts: true, startNow: true });
    if (started.kind !== "paid") throw new Error();
    expect(started).toMatchObject({ amount: 140, startNow: true });
    expect(Date.parse(started.withdrawUntil!) - Date.parse(started.at)).toBe(14 * 86_400_000);
  });
  it("a visitor enrols in nothing", async () => {
    await expect(sampleSource().enrol({ way: "free", courseId: "1" })).rejects.toThrow();
  });
});

describe("S5 Enrol", () => {
  it("a recorded course asks the digital start-now question, unticked, and says the VAT", () => {
    const out = enrol("Business English Emails", { kind: "offer", offerId: offerOf("Business English Emails") });
    // The legal kit's words (rc.19): the consent to start, and the knowing loss of the right, both said.
    expect(out).toContain("I agree that you start giving me the digital content before my 14-day withdrawal period ends. I know that I lose my right of withdrawal once you start.");
    expect(out).not.toMatch(/type="checkbox"[^>]*checked/);
    expect(out).toContain("Total, VAT 23% included");
  });
  it("a live course in parts: pay once or in 3 parts, and the service's start-now line from the legal kit (D13)", () => {
    const out = enrol("B1 Evenings — Term 1", { kind: "offer", offerId: offerOf("B1 Evenings — Term 1") });
    expect(out).toContain("Pay once · €420.00");
    expect(out).toContain("3 parts of €140.00, one a month");
    expect(out).toContain("I ask you to start before my 14-day withdrawal period ends.");
  });
  it("a course both recorded and live is a service: its start-now line, never the digital one that gives the right up", () => {
    const title = "Business English Emails";
    const kind = (r: Record<string, unknown>) => (r["title"] === title ? { ...r, kind: "mixed" } : r);
    const cards = sampleCatalogueRows(rows);
    const mixed = catalogueOf({ ...cards, courses: cards.courses.map(kind), offers: cards.offers.map(kind) }, sampleExtras(rows));
    const way = { kind: "offer", offerId: offerOf(title) } as const;
    const digital = digitalStartLine("en-US")!;
    const out = enrol(title, way, { cat: mixed, course: mixed.courses.find((c) => c.title === title)! });
    expect(out).toContain(serviceStartLine("en-US"));
    expect(out).not.toContain(digital);
    expect(out).not.toContain("Leave it unticked to keep 14 days to withdraw.");
    expect(out).toContain("Recorded and live");
    expect(out).toContain("Recorded lessons, and live sessions with your class");
    // The same course, recorded only, still shows the digital line.
    const recorded = enrol(title, way);
    expect(recorded).toContain(digital);
    expect(recorded).not.toContain(serviceStartLine("en-US"));
  });
  it("what was bought says the right a service started at once keeps, and that a digital course's is gone", () => {
    const at = "2026-10-07T17:42:00Z";
    const live = "B1 Evenings — Term 1";
    const kept = enrol(live, { kind: "offer", offerId: offerOf(live) }, { done: { kind: "paid", offerId: offerOf(live), amount: 420, at, startNow: true, withdrawUntil: "2026-10-21T17:42:00Z" } });
    expect(kept).toContain("Asked: you can still withdraw until");
    expect(kept).not.toContain("there is no withdrawal period");
    const digital = "Business English Emails";
    expect(enrol(digital, { kind: "offer", offerId: offerOf(digital) }, { done: { kind: "paid", offerId: offerOf(digital), amount: 59, at, startNow: true, withdrawUntil: null } })).toContain("there is no withdrawal period");
  });
  it("a minor's purchase goes to the guardian, or to the office when none is linked", () => {
    const pron = { kind: "offer", offerId: offerOf("Pronunciation Lab: English sounds") } as const;
    expect(enrol("Pronunciation Lab: English sounds", pron, { me: { minor: true }, guardian: { name: "Carla Santos" } })).toContain("Ask Carla");
    const none = enrol("Pronunciation Lab: English sounds", pron, { me: { minor: true } });
    expect(none).toContain("Ask Tessera Languages to link a guardian");
    expect(none).not.toContain("Pay on the payment page");
  });
  it("a credit way with no credit left sends to the plans", () => {
    expect(enrol("Meetings in English", { kind: "credit" }, { member: { id: "m", planId: "3", current: true, ending: false, paidThrough: null, endsAt: null, creditsLeft: 0, ...MEMBER_REST } })).toContain("See the membership plans");
  });
});

describe("S2's ways lead somewhere this build serves", () => {
  const page = (over: Partial<Parameters<typeof CoursePage>[0]>) =>
    html(<CoursePage cat={cat} school={school} course={course("Meetings in English")} signedIn holding={undefined} saved={false} outline={{ status: "ready", value: [] }} onSave={nop} onCompare={nop} onEnrol={nop} onPlan={nop} {...over} />);
  it("no Buy where checkout waits; plans still go to S4", () => {
    const out = page({ can: { checkout: false, free: false, credit: false, waiting: false } });
    expect(out).not.toContain(">Buy<");
    expect(out).toContain(">Choose<");
  });
  it("a member's credit way reads her own credits (S2b)", () => {
    const out = page({ member: { id: "m", planId: "3", current: true, ending: false, paidThrough: "2026-10-31", endsAt: null, creditsLeft: 2, ...MEMBER_REST }, can: { checkout: true, free: true, credit: true, waiting: true } });
    expect(out).toContain("Use 1 of your 2 credits");
    expect(out).toContain(">Use a credit<");
  });
  it("a full course offers the waiting list in place of the ways", () => {
    const out = html(
      <CoursePage cat={cat} school={school} course={course("German A2 Intensive")} signedIn holding={undefined} saved={false} outline={{ status: "ready", value: [] }} onSave={nop} onCompare={nop} onEnrol={nop} places={{ classId: "4", full: true, waiting: 3, mine: false }} can={{ checkout: true, free: true, credit: true, waiting: true }} />,
    );
    expect(out).toContain("Join the waiting list");
    expect(out).not.toContain(">Buy<");
  });
});

describe("S5 with a membership (LA60)", () => {
  const planOf = (name: string) => cat.plans.find((p) => p.name === name)!;
  const memberOf = (name: string, current = true) => ({ id: "m", planId: planOf(name).id, current, ending: false, paidThrough: "2026-10-31", endsAt: null, creditsLeft: null, ...MEMBER_REST });
  it("a member whose plan opens the course starts it; it stays open while the membership is current", () => {
    const out = enrol("Meetings in English", { kind: "membership" }, { member: memberOf("Work collection") });
    expect(out).toContain("Your Work collection membership opens this course.");
    expect(out).toContain("Start the course");
  });
  it("a plan that does not open it, a credit plan, or no current membership: the plans instead", () => {
    for (const member of [memberOf("Library"), memberOf("Pick 3"), memberOf("Work collection", false), undefined]) {
      const out = enrol("Meetings in English", { kind: "membership" }, { member });
      expect(out).toContain("Your membership does not open this course.");
      expect(out).not.toContain("Start the course");
    }
  });
});

describe("S4 plans", () => {
  it("draws Join only while joining online is open", () => {
    expect(html(<Plans cat={cat} school={school} memberships={[]} online sending={null} onJoin={nop} />).match(/>Join</g)).toHaveLength(3);
    const closed = html(<Plans cat={cat} school={school} memberships={[]} online={false} sending={null} onJoin={nop} />);
    expect(closed).not.toContain(">Join<");
    expect(closed).toContain("Joining online isn&#x27;t open yet");
  });
  it("marks the learner's own plan and draws no Join on it", () => {
    const out = html(<Plans cat={cat} school={school} memberships={[{ id: "m", planId: "3", current: true, ending: false, paidThrough: "2026-10-31", endsAt: null, creditsLeft: 2, ...MEMBER_REST }]} online sending={null} onJoin={nop} />);
    expect(out).toContain("Your plan");
    expect(out.match(/>Join</g)).toHaveLength(2);
  });
  it("draws Join pressed only with the terms ticked, and the service start-now line on a plan that opens recorded courses: never the one that gives the right up", () => {
    const out = html(<Plans cat={cat} school={school} memberships={[]} online sending={null} onJoin={nop} />);
    // Each Join stands under its own unticked terms box, and is drawn disabled until it is ticked.
    expect(out.match(/I accept the Terms and the Withdrawal information of Tessera Languages\./g)).toHaveLength(3);
    expect(out.match(/<button[^>]*disabled=""[^>]*><span>Join</g)).toHaveLength(3);
    const recorded = cat.plans.filter((p) => opensRecorded(cat, p));
    expect(recorded.length).toBeGreaterThan(0);
    expect(out.match(/id="start-now-/g)).toHaveLength(recorded.length);
    for (const p of cat.plans) expect(out.includes(`id="start-now-${p.id}"`)).toBe(recorded.includes(p));
    expect(out.split(serviceStartLine("en-US")).length - 1).toBe(recorded.length);
    expect(out).toContain("You can still withdraw within the 14 days");
    expect(out).not.toContain(digitalStartLine("en-US")!);
    expect(out).not.toMatch(/lose my right|Leave it unticked/);
  });
});
