/**
 * The Tessera sample as a staff port (the gallery, the tests, and T17's demo): the same rows Adminium holds once the
 * sample is added, at the comps' moment (Tue 13 Oct 2026, 09:20 Lisbon), seen as one of the comps' people. Writes stay
 * in memory. A STAFF BUILD NEVER IMPORTS THIS FILE (`surfaceBuild.test.ts` reads the bundle for the sample's marks).
 */
import * as D from "../data/school-data.js";
import { sampleRows } from "../data/sampleSource.ts";
import { ROLES } from "../manifest/roles.ts";
import type { TableAction } from "../manifest/doors.ts";
import { figuresFromRows } from "../reports/o8.ts";
import { dayIn } from "./format.ts";
import type { StaffRole } from "./nav.ts";
import type { ModuleId, Row, SampleExtra, StaffMe, StaffPort } from "./port.ts";

/** The comps' people (`WHO`, lib.mjs:231): Inês the owner and head, Rui the office, Beatriz finance, Kofi an instructor. */
export const PERSONAS = {
  ines: "owner",
  head: "head",
  rui: "office",
  beatriz: "finance",
  kofi: "instructor",
} as const satisfies Record<string, StaffRole>;
export type Persona = keyof typeof PERSONAS;

const ZONE = "Europe/Lisbon";
const TODAY = D.CLOCK.date as string;

const granted = new Map(ROLES.map((r) => [r.key, new Set<string>(r.permissions)]));
export const canAs = (role: StaffRole) => (table: string, action: TableAction): boolean =>
  role === "owner" || (granted.get(role)?.has(`table:@${table}:${action}`) ?? false);

export function sampleExtra(): SampleExtra {
  type Inv = { no: string; to: string; student?: string; what: string; amount: number; state: "paid" | "due"; due?: string; paid?: string | null; way?: string; reverseCharge?: boolean; seats?: number; perSeat?: number };
  return {
    factor: Object.fromEntries((D.STAFF as { id: string; factor: boolean }[]).map((s) => [s.id, s.factor])),
    // The comps' one application is the sample's first (Samir's, for B1 Evenings — Term 2).
    answers: { "1": (D.APPLICATIONS as { answers: [string, string][] }[])[0]!.answers },
    // The comps keep money in cents.
    invoices: (D.INVOICES as Inv[]).map((i) => ({
      no: i.no,
      to: i.to,
      student: i.student ?? null,
      what: i.what,
      amount: i.amount / 100,
      state: i.state,
      due: i.due ?? null,
      paid: i.paid ?? null,
      way: i.way ?? null,
      reverseCharge: i.reverseCharge === true,
      seats: i.seats ?? null,
      perSeat: i.perSeat === undefined ? null : i.perSeat / 100,
    })),
  };
}

export function sampleStaff(persona: Persona = "ines"): StaffPort {
  const role = PERSONAS[persona];
  const id = persona === "head" ? "ines" : persona;
  const person = (D.STAFF as { id: string; name: string; role: string }[]).find((s) => s.id === id)!;
  const me: StaffMe = {
    id: person.id,
    name: person.name,
    email: `${person.name.split(" ")[0]!.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()}@example.com`,
    role,
    roleName: persona === "head" ? "Head of school" : person.role,
    can: canAs(role),
  };
  const base = sampleRows();
  const tables = new Map<string, Row[]>();
  const rowsOf = (ref: string): Row[] => {
    let rows = tables.get(ref);
    if (rows === undefined) {
      rows = (base[ref] ?? []).map((r) => ({ ...r }));
      tables.set(ref, rows);
    }
    return rows;
  };
  const modules: Record<ModuleId, boolean> = { creator: true, academy: true, school: true };
  const refuse = (ref: string, action: TableAction) => {
    if (!me.can(ref, action)) throw Object.assign(new Error(`${role} may not ${action} ${ref}`), { status: 403, code: "FORBIDDEN" });
  };
  return {
    source: "sample",
    me: () => me,
    zone: () => ZONE,
    currency: () => "EUR",
    today: () => TODAY,
    modules: () => ({ ...modules }),
    rows: async (ref) => {
      refuse(ref, "read");
      return rowsOf(ref).map((r) => ({ ...r }));
    },
    create: async (ref, values) => {
      refuse(ref, "create");
      const rows = rowsOf(ref);
      const row = { id: rows.reduce((m, r) => Math.max(m, Number(r["id"] ?? 0)), 0) + 1, ...values };
      rows.push(row);
      return { ...row };
    },
    update: async (ref, rowId, patch) => {
      refuse(ref, "update");
      const row = rowsOf(ref).find((r) => r["id"] === rowId);
      if (row === undefined) throw Object.assign(new Error(`no ${ref} ${String(rowId)}`), { status: 404, code: "NOT_FOUND" });
      Object.assign(row, patch);
      return { ...row };
    },
    reports: async (scope) => {
      const all = Object.fromEntries(Object.keys(base).map((ref) => [ref, rowsOf(ref)]));
      return figuresFromRows({ ...scope, connectionId: "sample", table: (ref) => ref }, all, (v) => (typeof v === "string" ? (v.length === 10 ? v : dayIn(v, ZONE)) : null));
    },
    setPart: async (part, on) => {
      if (role !== "owner") throw Object.assign(new Error("only the owner switches parts"), { status: 403, code: "FORBIDDEN" });
      modules[part] = on;
    },
    payments: () => ({ on: true, online: true }),
    addSample: async () => undefined,
    extra: sampleExtra(),
  };
}
