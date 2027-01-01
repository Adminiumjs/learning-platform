/**
 * The staff side's one way to the school's data: the signed-in person, the rows of the app's tables, writes, and the
 * report figures. Two sources satisfy it: `liveStaff.ts` (Adminium's session transport, the only one a staff build
 * carries) and `sampleStaff.ts` (the Tessera sample in memory, for the gallery and the demo).
 *
 * A part of a screen whose door waits on an unbuilt change (`STAFF_DOORS` `waits`) reads `extra`: the sample school's
 * own figures on the sample, `null` on a live install, where the screen says the part isn't available yet (DT16-4).
 */
import type { Figures, ReportScope } from "../reports/o8.ts";
import type { StaffRole } from "./nav.ts";
import type { TableAction } from "../manifest/doors.ts";

export type Row = Record<string, unknown>;
export type ModuleId = "creator" | "academy" | "school";

export interface StaffMe {
  /** The signed-in person's id: what a staff column holds (a person who can sign in, or nothing). */
  id: string | null;
  name: string;
  email: string;
  role: StaffRole | null;
  /** The role as the school names it ("School office"); the owner's is "Owner". */
  roleName: string;
  can: (table: string, action: TableAction) => boolean;
  /** Their role needs a second factor they have not set up (LA23): until they do, the role grants nothing. */
  secondFactorNeeded?: boolean;
}

/**
 * Figures for doors that wait (Invoices' CR-INV-1/2, the Earnings add-on, plan 90's members, LA23), on the sample only.
 * Each slice adds the part its screen draws.
 */
export interface SampleExtra {
  /** Who has a second factor set, by staff `user_id` (O4). */
  factor: Record<string, boolean>;
  /** The school's invoices (the Invoices add-on, CR-INV-1/2): O5, and O8's "Fees outstanding". Amounts in units. On live, O5 reads them from the Fees tables (`fees.ts`). */
  /**
   * Plan 90's members as the comp draws them (LA28: a sample can't write Adminium's member rows), in the tables' own
   * shape: memberships with the member's name, their periods, and the courses a lapsed member's credits had opened.
   */
  members: { memberships: Row[]; periods: Row[]; unlocks: Row[] };
  /** The Earnings add-on's block (T12) as the comps draw it: O6, through `staff/earnings.ts`. */
  earnings: import("./earnings.ts").Earnings;
  /** An application's answers (kept by the Forms add-on), by application id: O3. */
  answers: Record<string, [string, string][]>;
  invoices: { no: string; to: string; student: string | null; what: string; amount: number; state: "paid" | "due"; due: string | null; paid: string | null; way: string | null; reverseCharge: boolean; seats: number | null; perSeat: number | null; recordedBy: string | null; place: string | null; vatNo: string | null; /** Its own; the school's where it names none. */ currency?: string | null }[];
  /** Credit notes on refunds (CR-INV-1): O5. Amounts in units. */
  creditNotes: { key?: string; no: string; invoice: string; amount: number; date: string; why: string; currency?: string | null }[];
  /** Pause a student's access while their fee is overdue (D38; LA1). Off by default. */
  pauseOverdue: boolean;
}

/** One action on one membership through Adminium's member desk (plan 90's staff routes; Bookings sends the same). */
export type MemberActionInput = { action: "pause" | "resume" | "cancel" | "undo-cancel" | "move-price" } | { action: "cancel-now"; refund: string | null };
export type MemberAction = "pause" | "resume" | "cancel" | "undo-cancel" | "change" | "upgrade" | "desk-payment" | "cancel-now" | "move-price" | "end-trial";

/** A member as Adminium's desk shows them: its record's id, status and the actions this person may take. */
export interface MemberPanel {
  membership: { id: string; status: string; cancelAtPeriodEnd: boolean; pauseFrom: string | null; priceMoveFrom: string | null; needsLookReason: string | null };
  actions: MemberAction[];
  unused: { periodId: string; amount: string } | null;
}

/** One thing an invoice lacks: whose detail it is, and the add-on's sentence in each language. */
/** What Adminium says of a draft before it goes: what holds it back, and what is only worth a look (a name the PDF cannot write). */
export interface InvoiceCheck {
  reasons: HeldReason[];
  hints: HeldReason[];
}

export interface HeldReason {
  code: string;
  about: "customer" | "invoice" | "settings";
  text: Readonly<Record<string, string>>;
}

/** A column of an import: the file's header, the table's column, and for a link the column its row is named by. */
export interface ImportColumn {
  from: string;
  to: string;
  by?: string;
}

/** An import's answer: the dry run's lines, and once run what was written. */
export interface ImportResult {
  total: number;
  valid: number;
  invalid: number;
  issues: { row: number; column: string; message: string; value: string }[];
  done: { inserted: number; skipped: number; alreadyHere: number } | null;
}

/** A film on the video service: sent, being prepared, ready to play, or not; its length once it is ready. */
export interface FilmState {
  state: "waiting" | "processing" | "ready" | "errored" | "deleted";
  seconds: number | null;
}

/** Why a film was not taken by the video service, as the screen says it. */
export class FilmRefused extends Error {
  readonly why: "hours" | "failed";
  constructor(why: "hours" | "failed") {
    super(why === "hours" ? "the school's video hours are used up" : "the film was not sent");
    this.why = why;
  }
}

export interface StaffPort {
  readonly source: "sample" | "live";
  me(): StaffMe;
  /** The school's zone and currency, and today on its calendar (`YYYY-MM-DD`). */
  zone(): string;
  currency(): string;
  today(): string;
  modules(): Record<ModuleId, boolean>;
  /** The add-ons attached to the app and switched on, by key: their tables are read as `<key>/<table>` (`earnings/lines`). */
  addOns(): readonly string[];
  /** Every row of a table this person reads; `where` keeps the rows whose column holds a value. */
  rows(ref: string, where?: { column: string; is: string }): Promise<Row[]>;
  /** Somebody who made their own account and has not opened it yet, by their address: no list shows them (`rows`). */
  unopened(email: string): Promise<Row | null>;
  /** Whether any row's column holds one of these values. */
  any(ref: string, column: string, values: readonly string[]): Promise<boolean>;
  /** What a draft invoice still lacks to go out, and what is worth a look first, in the Invoices add-on's words. */
  invoiceCheck(id: string): Promise<InvoiceCheck>;
  /** Where the printed invoice, or a credit note, opens in a tab of its own, drawn by Adminium; null on the sample, which draws none. */
  invoicePaper(id: string, locale: string, credit?: boolean): Promise<string | null>;
  create(ref: string, values: Row): Promise<Row>;
  update(ref: string, id: unknown, patch: Row): Promise<Row>;
  /** Delete a row (a collection's course taken off a plan). */
  remove(ref: string, id: unknown): Promise<void>;
  /**
   * Send a file to Adminium for a file column (LA33): answers the ref the row's column holds. The column's own rule
   * says which files are taken; a row named by `recordId` is attached at once.
   */
  upload(file: Blob, target: { table: string; column: string; filename: string; recordId?: unknown }): Promise<string>;
  /**
   * Send a film to the school's video service, for one row that is already made: answers the ref the row's column
   * holds (`vid_…`), or null where the install has no video service, and the film is then uploaded as a file.
   */
  film(file: Blob, target: { table: string; column: string; recordId: unknown; title: string }): Promise<string | null>;
  /** Where a film on the video service stands; null for one Adminium no longer knows. */
  filmState(ref: string): Promise<FilmState | null>;
  /** A file's bytes through the staff session (LA33): a lesson file the course export carries. */
  bytes(path: string): Promise<{ bytes: Uint8Array; filename: string | null }>;
  /** Adminium's member desk for one membership row (O10); null where Adminium keeps no record of it. */
  memberPanel(memberId: unknown): Promise<MemberPanel | null>;
  memberAction(id: string, input: MemberActionInput): Promise<void>;
  /** O8's figures for a scope (`src/reports/o8.ts`). */
  reports(scope: Omit<ReportScope, "connectionId" | "table">): Promise<Figures>;
  /** Switch a part of the app on or off (O11; the owner). */
  setPart(part: ModuleId, on: boolean): Promise<void>;
  /** Whether Adminium's payments are switched on for the app, and take money online (Studio › Payments). */
  payments(): { on: boolean; online: boolean };
  /** Add the Tessera sample to this install, and wait until it is in (O11's "Add sample data"; the owner). */
  addSample(): Promise<void>;
  /**
   * O3's import (LA11): a CSV into one of the app's tables through Adminium's imports, a link cell naming its row by a
   * column no two rows share (`by`). Without `run` it is the dry run: what each line would do. With it, the lines are
   * written and the result told.
   */
  importFile(table: string, csv: string, columns: ImportColumn[], options: { mode: "insert" | "skip"; matchColumn?: string; run: boolean }): Promise<ImportResult>;
  readonly extra: SampleExtra | null;
}

/** A door that waits, asked on a live install. */
export class WaitingPart extends Error {
  readonly waits: readonly string[];
  constructor(waits: readonly string[]) {
    super(`waits on ${waits.join(", ")}`);
    this.waits = waits;
  }
}
