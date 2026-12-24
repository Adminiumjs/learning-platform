/**
 * The staff menus by job (the comps' `ROLE_NAV`) against the roles the plan gives each screen (`STAFF_SCREENS`), the
 * rows Adminium's sidebar offers (`requires`), and the frame each of the comps' people sees.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { StaffApp } from "../app/StaffApp.tsx";
import { I18nProvider } from "../i18n/index.tsx";
import { STAFF_SCREENS, type StaffScreen } from "../manifest/doors.ts";
import { ROLES } from "../manifest/roles.ts";
import { SURFACE_NAV } from "../surface-nav.ts";
import { landingFor, menuFor, menuViewOf, PARAM_PARENT, roleOf, VIEW_OF_SCREEN, type StaffRole } from "./nav.ts";
import { sampleStaff, type Persona } from "./sampleStaff.ts";
import { staff } from "./state.ts";

const all = () => true;
const STAFF_NAV_KEYS = SURFACE_NAV.filter((e) => e.side === "staff").map((e) => e.view as string);
const ROLE_KEYS: StaffRole[] = ["teacher", "assistant", "instructor", "office", "finance", "head", "owner"];
const sees = (role: StaffRole, view: string) => menuFor(role, all).some((g) => g.items.some((i) => i.key === view));

describe("the staff menus", () => {
  it("each O screen is in the menu of exactly the roles the plan gives it (set-up: the owner, from Settings)", () => {
    for (const [screen, view] of Object.entries(VIEW_OF_SCREEN)) {
      const plan = [...STAFF_SCREENS[screen as StaffScreen]!.roles].sort();
      const menu = ROLE_KEYS.filter((r) => (view === "setup" ? r === "owner" : sees(r, menuViewOf(view)))).sort();
      expect(menu, `${screen} ${view}`).toEqual(plan);
    }
  });
  it("Adminium's sidebar offers a row only to the roles whose menu has it", () => {
    const held = new Map(ROLES.map((r) => [r.key, new Set<string>(r.permissions)]));
    for (const e of SURFACE_NAV) {
      if (e.side !== "staff" || !("requires" in e)) continue;
      for (const role of ROLE_KEYS.filter((r) => r !== "owner")) {
        const expected = e.view === "setup" ? false : sees(role, e.view);
        expect(held.get(role)!.has(e.requires), `${e.view} for ${role}`).toBe(expected);
      }
    }
  });
  it("leaves out an item with no screen, and lands on the first that has one", () => {
    expect(menuFor("office", (k) => k === "reports")).toEqual([{ group: "reports", items: [expect.objectContaining({ key: "reports" })] }]);
    expect(landingFor("finance")).toBe("fees");
  });
  it("opens a screen reached with an id under its menu item (T15)", () => {
    expect(menuViewOf("outline")).toBe("courses");
    expect(menuViewOf("liveclass")).toBe("today");
    expect(menuViewOf("setup")).toBe("settings");
    expect(menuViewOf("fees")).toBe("fees");
    for (const [view, parent] of Object.entries(PARAM_PARENT)) expect(STAFF_NAV_KEYS, view).toContain(parent);
  });
  it("reads the role from Adminium's slugs; the owner holds none", () => {
    expect(roleOf(["learning-platform-office"], "learning-platform", false)).toBe("office");
    expect(roleOf(["learning-platform-teacher", "learning-platform-head"], "learning-platform", false)).toBe("head");
    expect(roleOf([], "learning-platform", true)).toBe("owner");
    expect(roleOf(["other-app-office"], "learning-platform", false)).toBeNull();
  });
});

const draw = (persona: Persona, built = all) => {
  staff.set({ port: sampleStaff(persona), view: "reports", school: "Tessera Languages", theme: "light" });
  return renderToStaticMarkup(
    <I18nProvider>
      <StaffApp built={built} />
    </I18nProvider>,
  );
};

describe("the frame (staffShell)", () => {
  it("names the school, the side and the person, with their role", () => {
    const out = draw("rui");
    expect(out).toContain("Tessera Languages");
    expect(out).toContain(">Staff<");
    expect(out).toContain("Rui Matos");
    expect(out).toContain('data-side="staff"');
  });
  it("draws each person's groups, in the comps' order", () => {
    const groups = (p: Persona) => [...draw(p).matchAll(/class="s-group">([^<]+)</g)].map((m) => m[1]);
    expect(groups("rui")).toEqual(["Teach", "Office", "Money", "Reports"]);
    expect(groups("beatriz")).toEqual(["Money", "Reports"]);
    expect(groups("kofi")).toEqual(["Teach", "Content", "Money"]);
    expect(groups("head")).toEqual(["Teach", "Content", "Office", "Money", "Reports"]);
    expect(groups("ines")).toEqual(["Teach", "Content", "Office", "Money", "Reports", "Settings"]);
  });
  it("marks the screen on show, and says so when it isn't built yet", () => {
    const out = draw("beatriz");
    expect(out).toMatch(/aria-current="page"[^>]*>.*?Reports/);
    expect(draw("beatriz", () => false)).toContain("This screen comes with a later update.");
  });
});
