import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { offered, partOffered } from "../../app/screens.ts";
import { WaitingDoor } from "../../data/port.ts";
import { sampleRows, sampleSource } from "../../data/sampleSource.ts";
import { schoolOf } from "../../data/schoolRow.ts";
import { spanOf } from "../../i18n/format.ts";
import { I18nProvider } from "../../i18n/index.tsx";
import { Invite, Student, Students, Week } from "./Guardian.tsx";

const rows = sampleRows();
const school = schoolOf(rows["settings"]![0]!);
const nop = () => undefined;
const html = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);
const text = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
const carla = () => sampleSource({ as: "carla.santos@example.com" });

describe("G1, G2: a guardian's students", () => {
  it("Carla follows Leo and Clara; she is a guardian, Aylin is not", async () => {
    expect((await carla().me())!.guards).toBe(true);
    expect((await sampleSource({ as: "aylin.demir@example.com" }).me())!.guards).toBe(false);
    expect((await carla().wards()).map((w) => [w.name, w.className, w.year])).toEqual([
      ["Leo Santos", "Teen B1", "2026/27"],
      ["Clara Santos", "Teen B2", "2026/27"],
    ]);
  });
  it("G1 for Leo: the room change, Vocabulary 3, latest grades, the approval, his absence, the invoice", async () => {
    const c = carla();
    const [leo] = await c.wards();
    const v = await c.ward(leo!.id);
    const out = text(html(<Students school={school} ward={v} canNote sending={false} onApprove={nop} onAbsence={nop} onStudent={nop} onWeek={nop} />));
    expect(out).toContain("No class today. Next: Wed 14 Oct, 16:30 · Room 4 (changed)");
    expect(out).toContain("Vocabulary 3");
    expect(out).toContain("Test 1 (paper)16 / 20");
    expect(out).toContain("Leo asked to buy Pronunciation Lab: English sounds, €39.00.");
    expect(out).toContain("1 absence · Mon 12 Oct · Family (your note)");
    expect(out).toContain("TSR-2026-0141");
  });
  it("G1b: Clara has class today and nothing to approve", async () => {
    const c = carla();
    const [, clara] = await c.wards();
    const v = await c.ward(clara!.id);
    const out = text(html(<Students school={school} ward={v} canNote sending={false} onApprove={nop} onAbsence={nop} onStudent={nop} onWeek={nop} />));
    expect(out).toContain("Teen B2 · Tue 13 Oct, 16:30–18:00 · Room 3");
    expect(out).toContain("Nothing to approve.");
  });
  it("G2 tabs: the report card read-only, attendance with the note, copies of staff threads", async () => {
    const c = carla();
    const [leo] = await c.wards();
    const v = await c.ward(leo!.id);
    const grades = text(html(<Student school={school} ward={v} tab="grades" canNote onTab={nop} onAbsence={nop} />));
    expect(grades).toContain("Promoted to Teen B1");
    expect(grades).not.toContain("Print");
    expect(grades).toContain("This term's report card: published by Fri 18 Dec.");
    const att = text(html(<Student school={school} ward={v} tab="attendance" canNote onTab={nop} onAbsence={nop} />));
    expect(att).toContain("Mon 12 OctAbsentFamily · your note");
    const msgs = text(html(<Student school={school} ward={v} tab="messages" canNote onTab={nop} onAbsence={nop} />));
    expect(msgs).toContain("Room 4 on Wednesday");
  });
  it("approving and declining, and an absence note to the teacher", async () => {
    const c = carla();
    const [leo] = await c.wards();
    const [a] = (await c.ward(leo!.id)).approvals;
    expect(await c.answerApproval(a!.id, true, "en-US")).toBeNull();
    expect((await c.ward(leo!.id)).approvals).toHaveLength(0);
    const sent = await c.sendAbsence(leo!.id, "2026-10-14", "other", "");
    expect(sent.to).toBe("Marta Ferreira");
    expect((await c.ward(leo!.id)).absenceNotes).toHaveLength(2);
  });
  it("another guardian's student is not hers", async () => {
    await expect(carla().ward("999")).rejects.toThrow();
  });
  it("F: Leo's week 5–9 Oct", async () => {
    const c = carla();
    const [leo] = await c.wards();
    const w = await c.wardWeek(leo!.id, new Date(c.now()).toISOString());
    expect([w.from, w.to, w.present, w.classes, w.due]).toEqual(["2026-10-05", "2026-10-09", 2, 2, ["Vocabulary 3"]]);
    expect(spanOf("en-US", w.from, w.to)).toBe("5–9 Oct");
    expect(text(html(<Week school={school} week={w} />))).toContain("Room change: Room 4");
  });
});

describe("P2 A: becoming a guardian", () => {
  it("the invited e-mail gets a code; the code waits for the office (a minor) or the student (an adult)", async () => {
    const v = sampleSource();
    expect(text(html(<Invite invite={await v.invitation("link-3")} zone={school.zone} step={{ kind: "email" }} sending={false} onEmail={nop} onCode={nop} />))).toContain("Follow Maya's learning");
    await v.proveInviteEmail("link-3", "someone@example.com");
    expect(await v.checkInviteCode("link-3", "482917")).toMatchObject({ ok: false });
    await v.proveInviteEmail("link-3", "rita.costa@example.com");
    const maya = await v.checkInviteCode("link-3", "482 917");
    expect(maya).toMatchObject({ proved: { waitingFor: "office" } });
    await v.proveInviteEmail("link-4", "paulo.pires@example.com");
    expect(await v.checkInviteCode("link-4", "482917")).toMatchObject({ proved: { waitingFor: "student" } });
  });
  it("an ended invitation, and no invitation: paying never makes a guardian", async () => {
    const v = sampleSource();
    expect(text(html(<Invite invite={await v.invitation("link-5")} zone={school.zone} step={{ kind: "email" }} sending={false} onEmail={nop} onCode={nop} />))).toContain("This invitation has ended.");
    expect(text(html(<Invite invite={null} zone={school.zone} step={{ kind: "email" }} sending={false} onEmail={nop} onCode={nop} />))).toContain("Paying for a course doesn't let you follow a student.");
  });
});

describe("guardian doors", () => {
  it("G1, G2 and the week are served on a connected build (LA10); the invitation's page waits on its mail (LA44)", () => {
    for (const v of ["students", "student", "week"] as const) expect([v, offered(v, "public"), offered(v, "sample")]).toEqual([v, true, true]);
    expect([offered("invite", "public"), offered("invite", "sample")]).toEqual([false, true]);
    expect(partOffered("student", "absence", "public")).toBe(true);
  });
  it("the invitation's page names no student until the guardian has proved the address", async () => {
    const { liveDoors } = await import("../../data/publicLive.ts");
    const client = { list: async () => ({ data: [{ school_name: "Tessera Languages" }] }), signedInAs: async () => null } as never;
    expect(await liveDoors(client, null).invitation("3")).toEqual({ student: "", school: "Tessera Languages", ended: false, proved: null });
    const page = html(<Invite invite={{ student: "", school: "Tessera Languages", ended: false, proved: null }} zone="Europe/Lisbon" step={{ kind: "email" }} sending={false} onEmail={() => {}} onCode={() => {}} />);
    expect(page).toContain("Follow your student");
    expect(page).not.toContain("{name}");
  });
  it("the public source without its raw doors says LA10", async () => {
    const { publicSource } = await import("../../data/publicSource.ts");
    const port = publicSource({} as never);
    const e = await port.wards().catch((x: unknown) => x);
    expect(e instanceof WaitingDoor ? e.waits : e).toEqual(["LA10"]);
  });
});
