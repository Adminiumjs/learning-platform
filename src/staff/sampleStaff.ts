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
import { parseCsv } from "./csv.ts";
import type { ImportResult, ModuleId, Row, SampleExtra, StaffMe, StaffPort } from "./port.ts";

/**
 * The comps' people (`WHO`, lib.mjs:231): Inês the owner and head, Rui the office, Beatriz finance, Kofi an instructor;
 * Daniel (B1 Evenings) and Marta (Teen B1) teachers, and Leonor an assistant (P3's boards, T18).
 */
export const PERSONAS = {
  ines: "owner",
  head: "head",
  rui: "office",
  beatriz: "finance",
  kofi: "instructor",
  daniel: "teacher",
  marta: "teacher",
  leonor: "assistant",
} as const satisfies Record<string, StaffRole>;
export type Persona = keyof typeof PERSONAS;

const ZONE = "Europe/Lisbon";
const TODAY = D.CLOCK.date as string;

const granted = new Map(ROLES.map((r) => [r.key, new Set<string>(r.permissions)]));

/** The tables a role reads only its own rows of (`limits.<table>.rows.read`, `roles.ts`). */
const ownReads = new Map(
  ROLES.map((r) => [r.key, new Set(Object.entries((r.limits ?? {}) as Record<string, { rows?: { read?: unknown } }>).filter(([, l]) => l.rows?.read !== undefined).map(([t]) => t))]),
);

/**
 * A teacher's, an assistant's or an instructor's own rows, as Adminium cuts them on a live install (`belongs.ts`): the
 * courses they are listed on or teach as instructor, the classes they teach and their courses' classes, and what hangs
 * off those. T15a: the sample cuts them the same way, so a screen drawn from it is the person's own.
 */
function reachOf(rowsOf: (ref: string) => Row[], userId: string): (ref: string, row: Row) => boolean {
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  const mine = new Set(rowsOf("staff").filter((x) => s(x["user_id"]) === userId).map((x) => s(x["id"])));
  const courses = new Set(
    rowsOf("courses")
      .filter((c) => mine.has(s(c["instructor_id"])) || rowsOf("course_staff").some((x) => s(x["course_id"]) === s(c["id"]) && mine.has(s(x["staff_id"]))))
      .map((c) => s(c["id"])),
  );
  const classes = new Set(
    rowsOf("classes")
      .filter((c) => courses.has(s(c["course_id"])) || rowsOf("class_staff").some((x) => s(x["class_id"]) === s(c["id"]) && mine.has(s(x["staff_id"]))))
      .map((c) => s(c["id"])),
  );
  return (ref, row) => {
    if (ref === "courses") return courses.has(s(row["id"]));
    if (ref === "classes") return classes.has(s(row["id"]));
    if (ref === "reports") return rowsOf("posts").some((p) => s(p["id"]) === s(row["post_id"]) && courses.has(s(p["course_id"])));
    // A mark is its class's, and its enrolment's (whose course is the session's): either way in.
    if (ref === "attendance") return classes.has(s(row["class_id"])) || courses.has(s(row["course_id"]));
    if ("class_id" in row && !("course_id" in row)) return classes.has(s(row["class_id"]));
    if ("course_id" in row) return courses.has(s(row["course_id"]));
    return true;
  };
}
/** The Earnings add-on's tables a role reads through the app (`roles[].tables`), as `earnings/<table>`. */
const addOnReads = new Map(ROLES.map((r) => [r.key, new Set(((r as { tables?: { addOn: string; table: string }[] }).tables ?? []).map((t) => `${t.addOn}/${t.table}`))]));
/** Who holds Earnings' own "Earnings · finance" role in the sample: the owner, who installed it, and Beatriz in finance. */
const EARNINGS_FINANCE: ReadonlySet<StaffRole> = new Set(["owner", "finance"]);

export const canAs = (role: StaffRole) => (table: string, action: TableAction): boolean => {
  if (table.startsWith("earnings/")) return (EARNINGS_FINANCE.has(role) && action !== "delete") || (action === "read" && addOnReads.get(role)?.has(table) === true);
  return role === "owner" || (granted.get(role)?.has(`table:@${table}:${action}`) ?? false);
};

/** Earnings' payees and share rules as the sample holds them (D.SHARE_RULES): O4's shares card. */
function sampleEarningsRows(rows: Record<string, Row[]>): Record<string, Row[]> {
  type R = { course: string; payee: string; percent: number };
  const staffRows = D.STAFF as { id: string; name: string }[];
  const payeeKeys = [...new Set((D.SHARE_RULES as R[]).map((r) => r.payee))];
  const payees = payeeKeys.map((key, i) => ({ id: i + 1, name: staffRows.find((x) => x.id === key)?.name ?? key, kind: "instructor", code: null, active: true }));
  const courseId = (key: string) => rows["courses"]!.find((c) => c["title"] === (D.course(key) as { title: string }).title)?.["id"];
  const rules = (D.SHARE_RULES as R[]).map((r, i) => ({ id: i + 1, payee_id: payeeKeys.indexOf(r.payee) + 1, kind: "sale", applies_table: "courses", applies_row: String(courseId(r.course)), percent: r.percent, base: "net-less-fee", hold_days: null, from_on: "2026-09-01", to_on: null }));
  return { "earnings/payees": payees, "earnings/rules": rules };
}

/** The comps' ledger (`D.LEDGER`, cents) in units, its payees named, the membership shares per payee. */
function sampleEarnings(): SampleExtra["earnings"] {
  type L = { id: string; payee: string; date: string; kind: string; course?: string; ref: string; amount: number; member?: string; why?: string };
  type S = { member: string; month: string; gross: number; part: number; total: number; kofiLessons: number; kofiAmount: number };
  const people = D.PEOPLE as { id: string; name: string }[];
  const staffRows = D.STAFF as { id: string; name: string }[];
  const name = (id: string) => staffRows.find((s) => s.id === id)?.name ?? people.find((p) => p.id === id)?.name ?? id;
  const lines = (D.LEDGER.lines as L[]).map((l) => ({ id: l.id, payee: l.payee, date: l.date, kind: l.kind as never, course: l.course === undefined ? null : ((D.COURSES as { id: string; title: string }[]).find((c) => c.id === l.course)?.title ?? null), ref: l.ref, amount: l.amount / 100, member: l.member ?? null, why: l.why ?? null }));
  return {
    payees: [...new Set(lines.map((l) => l.payee))].map((id) => ({ id, name: name(id), tax: (D.PAYEE_TAX as Record<string, string>)[id] ?? null })),
    lines,
    shares: (D.LEDGER.shares as S[]).map((s) => ({ member: s.member, month: s.month, gross: s.gross / 100, part: s.part / 100, total: s.total, lessons: { kofi: s.kofiLessons }, amounts: { kofi: s.kofiAmount / 100 } })),
    statements: (D.STATEMENTS as { no: string; payee: string; month: string; issued: string; kind: string; amount: number }[]).map((s) => ({ ...s, amount: s.amount / 100 })),
    // The sample stands for an install where Earnings heard every payment (each a sale of its course, bundle or plan):
    // every month the sample took money in reads checked.
    checked: [...new Set(["2026-09", ...(sampleRows()["payments"] ?? []).filter((p) => p["voided"] !== true && typeof p["paid_at"] === "string").map((p) => String(p["paid_at"]).slice(0, 7))])].sort(),
    rule: "50% of the member's payment, net of VAT and the provider fee, shared by completed lessons.",
  };
}

export function sampleExtra(): SampleExtra {
  type Inv = { no: string; to: string; student?: string; what: string; amount: number; state: "paid" | "due"; due?: string; paid?: string | null; way?: string; reverseCharge?: boolean; seats?: number; perSeat?: number; recordedBy?: string };
  return {
    factor: Object.fromEntries((D.STAFF as { id: string; factor: boolean }[]).map((s) => [s.id, s.factor])),
    members: sampleMembers(),
    earnings: sampleEarnings(),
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
      recordedBy: i.recordedBy ?? null,
      // The comps' B2B customer: where it is and its VAT number (P5-O5).
      place: i.reverseCharge === true ? "Vigo, Spain" : null,
      vatNo: i.reverseCharge === true ? "ES-B00000000" : null,
    })),
    creditNotes: (D.CREDIT_NOTES as { no: string; invoice: string; amount: number; date: string; why: string }[]).map((c) => ({ ...c, amount: c.amount / 100 })),
    pauseOverdue: false,
  };
}

/**
 * O12's withdrawals sent by form: nobody's rows, so the shipped sample (its seeds) has none. One from Hugo, whose course
 * is inside its 14 days, one from an address nobody has, and one dealt with.
 */
function sampleNotices(people: Row[]): Row[] {
  const email = (name: string) => String(people.find((p) => p["name"] === name)?.["email"] ?? "");
  const one = (id: number, at: string, name: string, words: string, address: string, more: Row = {}): Row => ({
    id, number: `WD-${1000 + id}`, received_at: at, name, order_ref: words, scope: "all", which: null, email: address, language: "en-US", order_id: null, checked: false, staff_note: null, ...more,
  });
  return [
    one(1, "2026-10-02T08:40:00.000Z", "Grace Kim", "All courses, monthly", email("Grace Kim"), { checked: true, staff_note: "Ended the same day, money back by card." }),
    one(2, "2026-10-12T17:05:00.000Z", "Hugo Martins", "The course I bought last week", email("Hugo Martins")),
    one(3, "2026-10-12T19:30:00.000Z", "H. Example", "Business English", "h.example@example.org"),
  ];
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
  const own = sampleRows();
  const base: Record<string, Row[]> = { ...own, ...sampleEarningsRows(own), withdrawal_notices: sampleNotices(own["people"] ?? []) };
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
    // The sample draws Earnings' block (O6) and its share rules (O4).
    addOns: () => ["earnings"],
    invoicePaper: async () => null,
    invoiceCheck: async () => ({ reasons: [], hints: [] }),
    unopened: async () => null,
    rows: async (ref, where) => {
      refuse(ref, "read");
      const own = ownReads.get(role)?.has(ref) === true ? reachOf(rowsOf, id) : null;
      return rowsOf(ref)
        .filter((r) => (own === null || own(ref, r)) && (where === undefined || r[where.column] === where.is))
        .map((r) => ({ ...r }));
    },
    any: async (ref, column, values) => {
      refuse(ref, "read");
      return rowsOf(ref).some((r) => values.includes(String(r[column])));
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
      const was = row["certify_asked"];
      Object.assign(row, patch);
      // A certificate by hand (`issues.ts`): Adminium makes it from the course; the sample does the same.
      if (ref === "enrolments" && patch["certify_asked"] === true && was !== true && !rowsOf("certificates").some((c) => c["enrolment_id"] === rowId)) {
        const course = rowsOf("courses").find((c) => c["id"] === row["course_id"]);
        const certificates = rowsOf("certificates");
        certificates.push({ id: 90_000 + certificates.length, code: `CRT-SAMPLE${String(certificates.length).padStart(4, "0")}`, person_id: row["person_id"], course_id: row["course_id"], enrolment_id: rowId, title: course?.["title"], issued_on: dayIn(new Date().toISOString(), ZONE), expires_on: null, issued_by: me.name });
      }
      return { ...row };
    },
    // The sample keeps no files: an upload is named, never stored.
    upload: async (_file, target) => {
      refuse(target.table, "create");
      return `sample:${target.filename}`;
    },
    // Nor is there a video service behind it.
    film: async () => null,
    filmState: async () => null,
    bytes: async () => ({ bytes: new Uint8Array(), filename: null }),
    remove: async (ref, rowId) => {
      refuse(ref, "delete");
      const rows = rowsOf(ref);
      const at = rows.findIndex((r) => r["id"] === rowId);
      if (at >= 0) rows.splice(at, 1);
    },
    // The sample's members are drawings (LA28): Adminium's desk keeps no record of them.
    memberPanel: async () => null,
    memberAction: async () => {
      throw Object.assign(new Error("The sample's members aren't kept by Adminium."), { status: 404, code: "NOT_FOUND" });
    },
    reports: async (scope) => {
      const all = Object.fromEntries(Object.keys(own).map((ref) => [ref, rowsOf(ref)]));
      return figuresFromRows({ ...scope, connectionId: "sample", table: (ref) => ref }, all, (v) => (typeof v === "string" ? (v.length === 10 ? v : dayIn(v, ZONE)) : null));
    },
    setPart: async (part, on) => {
      if (role !== "owner") throw Object.assign(new Error("only the owner switches parts"), { status: 403, code: "FORBIDDEN" });
      modules[part] = on;
    },
    payments: () => ({ on: true, online: true }),
    addSample: async () => undefined,
    // The sample's import: each line as Adminium's would take it, a link named by its column.
    importFile: async (ref, csv, columns, options) => {
      refuse(ref, "create");
      const [head, ...lines] = parseCsv(csv);
      const issues: ImportResult["issues"] = [];
      const made: Row[] = [];
      lines.forEach((cells, n) => {
        const row: Row = {};
        for (const c of columns) {
          const value = cells[(head ?? []).indexOf(c.from)] ?? "";
          if (c.by === undefined) row[c.to] = value;
          else {
            const target = c.to === "person_id" ? "people" : c.to === "course_id" ? "courses" : c.to.replace(/_id$/, "s");
            const found = rowsOf(target).find((r) => String(r[c.by!] ?? "").toLowerCase() === value.toLowerCase());
            if (found === undefined) issues.push({ row: n + 1, column: c.from, message: `No ${target} row has ${c.by} ${value}.`, value });
            else row[c.to] = found["id"];
          }
        }
        if (issues.some((i) => i.row === n + 1)) return;
        if (options.mode === "skip" && options.matchColumn !== undefined && rowsOf(ref).some((r) => String(r[options.matchColumn!] ?? "").toLowerCase() === String(row[options.matchColumn!] ?? "").toLowerCase())) return;
        made.push(row);
      });
      const answer: ImportResult = { total: lines.length, valid: lines.length - new Set(issues.map((i) => i.row)).size, invalid: new Set(issues.map((i) => i.row)).size, issues, done: null };
      if (!options.run) return answer;
      const rows = rowsOf(ref);
      for (const row of made) rows.push({ id: rows.reduce((m, r) => Math.max(m, Number(r["id"] ?? 0)), 0) + 1, ...row });
      return { ...answer, done: { inserted: made.length, skipped: answer.valid - made.length, alreadyHere: answer.valid - made.length } };
    },
    extra: sampleExtra(),
  };
}

/** O10's members from the comps' list (LA28), shaped as the memberships, periods and credit unlocks tables. */
function sampleMembers(): SampleExtra["members"] {
  const rows = sampleRows();
  type M = { person: string; name?: string; plan: string; status: string; since: string; paidThrough: string; lapsedOn?: string; periods: string[]; failed?: string };
  type P = { id: string; name: string; price: number };
  type C = { person: string; period: string; used: { course: string; on: string }[] };
  const planId = (key: string) => rows["membership_plans"]!.find((p) => p["name"] === (D.PLANS as P[]).find((x) => x.id === key)!.name)!["id"];
  const nameOf = (m: M) => m.name ?? (D.person(m.person) as { name: string }).name;
  const personId = (m: M) => rows["people"]!.find((p) => p["name"] === nameOf(m))?.["id"] ?? null;
  const memberships = (D.MEMBERSHIPS as M[]).map((m, i) => ({
    id: i + 1,
    person_id: personId(m),
    name: nameOf(m),
    plan_id: planId(m.plan),
    status: m.status === "current" ? "active" : m.status,
    paid_through: m.paidThrough,
    joined_at: `${m.since}T09:00:00.000Z`,
    failed_on: m.failed ?? null,
  }));
  const periods = (D.MEMBERSHIPS as M[]).flatMap((m, i) =>
    m.periods.map((from, k) => {
      const end = new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)), 0)).toISOString().slice(0, 10);
      return { id: i * 10 + k + 1, membership_id: i + 1, plan_id: planId(m.plan), kind: "period", starts_on: from, ends_on: end, amount: (D.PLANS as P[]).find((p) => p.id === m.plan)!.price / 100, due: 0, state: "paid" };
    }),
  );
  const courseId = (key: string) => rows["courses"]!.find((c) => c["title"] === (D.course(key) as { title: string }).title)?.["id"];
  const unlocks = (D.CREDITS as C[]).flatMap((c) => {
    const m = (D.MEMBERSHIPS as M[]).findIndex((x) => x.person === c.person);
    return c.used.map((u, k) => ({ id: m * 10 + k + 1, membership_id: m + 1, course_id: courseId(u.course), unlocked_at: `${u.on}T10:00:00.000Z` }));
  });
  return { memberships, periods, unlocks };
}
