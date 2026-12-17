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
