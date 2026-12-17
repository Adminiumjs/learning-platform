/**
 * What the customer screens read and do, in one port (plan 92 T14 slice 0).
 *
 * Two sources stand behind it: the public client on the school's browser key
 * (`publicSource.ts`, connected and hosted builds) and the Tessera sample,
 * read-only (`sampleSource.ts`, the sample build). A screen never knows which.
 * Each slice adds the reads and actions its doors serve (`doors.ts`); a door
 * that waits on an engine change is a method the sample source answers and the
 * public source refuses with `WaitingDoor`, and the screen is not offered on a
 * connected build (`screens.ts`).
 */
import type { Catalogue } from "./catalogue.ts";

export type Shape = "creator" | "academy" | "school";
/** The app's three modules (`src/manifest/modules.ts`): which kinds of school this install is. */
export type ModuleId = Shape;

export interface School {
  name: string;
  /** The school's short mark (initials), drawn when there is no logo. */
  mark: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  zone: string;
  currency: string;
  language: string;
  minimumAge: number;
  ageOfMajority: number;
  tagline: string | null;
  /** The VAT rate in per cent, and whether the prices shown include it (S2, S18's small print). */
  vatRate: number | null;
  pricesIncludeVat: boolean;
}

/** The signed-in learner, from their own `people` row. */
export interface Me {
  id: string;
  name: string | null;
  /** The address the session proved. */
  email: string | null;
  language: string | null;
  ageConfirmed: boolean;
  minor: boolean;
  /** In a class of a school year (`classes.year_level_id`): a school's student, who sees the school's menus. */
  inSchool: boolean;
}

export type CodeResult = { ok: true } | { ok: false; triesLeft: number };

/** Why a sign-in step failed, in the words the screen has for it. */
export type SignInProblem = "too-soon" | "no-mail" | "locked" | "expired" | "wrong" | "offline" | "elsewhere" | "other";

export class SignInError extends Error {
  readonly problem: SignInProblem;
  /** For `elsewhere`: the customer surface's address where the same link opens. */
  readonly home: string | null;
  constructor(problem: SignInProblem, home: string | null = null) {
    super(problem);
    this.problem = problem;
    this.home = home;
  }
}

/** A door the engine does not serve yet: the change it waits on (`doors.ts`). */
export class WaitingDoor extends Error {
  readonly waits: readonly string[];
  constructor(waits: readonly string[]) {
    super(`waits on ${waits.join(", ")}`);
    this.waits = waits;
  }
}

export interface LearnerPort {
  readonly source: "sample" | "public";
  school(): Promise<School>;
  /**
   * The modules turned on, or null when this Adminium can't say: the public
   * config does not name them yet (LA29), and the menus then stay the
   * visitor's and the creator's.
   */
  modules(): Promise<ReadonlySet<ModuleId> | null>;
  me(): Promise<Me | null>;
  /** E-mail a sign-in link and a code for another device. The answer is the same for every address. */
  requestLink(email: string, lang: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<CodeResult>;
  /** Use the link from the e-mail (`/c#<token>`), once. False for a link used, expired or taken back. */
  openLink(token: string): Promise<boolean>;
  /** "Yes, I am at least N" (D15): the one value the person may write on their own age. */
  confirmAge(): Promise<void>;
  signOut(): Promise<void>;
  signOutEverywhere(): Promise<void>;
  /**
   * "Keep me signed in on this device" (S6): the school's limits, at most 30
   * days and 7 idle. Waits on LA13 on the public source.
   */
  keepSignedIn(on: boolean): Promise<void>;

  // ── the catalogue (slice 1: S1, S2, S3, S17, S18) ──
  /** Published courses, offers on sale, active plans, programmes and terms. */
  catalogue(): Promise<Catalogue>;
  /** A course's outline: module and lesson titles, never a body. Waits on LA24 on the public source. */
  outline(courseId: string): Promise<OutlineModule[]>;
  /** The courses the signed-in learner holds, and how (their enrolments). Empty when nobody is signed in. */
  holdings(): Promise<Holding[]>;
  /** The courses the signed-in learner saved (S17), newest first. Empty when nobody is signed in. */
  saved(): Promise<string[]>;
  setSaved(courseId: string, saved: boolean): Promise<void>;
  /** The learner's applications to programmes (S3 shows "Applied"). */
  applications(): Promise<Application[]>;
  /** Apply to a programme for a term (S3); its questions are a Forms form, linked when that door lands. */
  apply(programmeId: string, termId: string | null): Promise<void>;
}

export interface OutlineModule {
  id: string;
  title: string;
  lessons: { id: string; title: string; preview: boolean; opensAt: string | null }[];
}

/** One enrolment of the learner's: the course, the way in (`enrolments.way`), and how far. */
export interface Holding {
  courseId: string;
  way: "free" | "paid" | "parts" | "bundle" | "membership" | "credit" | "programme" | "seat" | "office" | "import";
  state: "active" | "paused" | "ended";
  lessonsDone: number | null;
  lessonsOf: number | null;
}

export interface Application {
  programmeId: string;
  termId: string | null;
  state: string;
}

/**
 * The menus a learner sees (plan §9.3): a school's student the school's, else
 * the academy's where the install runs one, else the creator's. Unknown modules
 * (no LA29 yet) give the creator's.
 */
export function shapeFor(modules: ReadonlySet<ModuleId> | null, me: Pick<Me, "inSchool"> | null): Shape {
  if (modules === null) return "creator";
  if (modules.has("school") && me?.inSchool === true) return "school";
  if (modules.has("academy")) return "academy";
  return "creator";
}
