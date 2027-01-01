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
import type { Finish } from "../lib/finish.ts";
import type { Billing } from "../lib/billing.ts";
import type { Paper } from "../lib/paper.ts";
import type { StillPaying } from "./stillPaying.ts";
import type { PublicMediaLink } from "@adminiumjs/public-client";

import type { Catalogue } from "./catalogue.ts";
import type { GradeScale } from "./catalogue.ts";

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
  /** Whether a stranger may make an account here, or only the school adds people. */
  signUp: boolean;
  /** How long a bought course stays at least, in years (O9): the pages promise it before anybody pays. */
  keepYears: number;
  tagline: string | null;
  /** The VAT rate in per cent, and whether the prices shown include it (S2, S18's small print). */
  vatRate: number | null;
  pricesIncludeVat: boolean;
  /** The certificate's words (D20): "Certificate of completion" unless the school is entitled to more. */
  certificateTitle: string;
  /** P8: the look the customer side wears (Classroom, Soft, Editorial), the owner's accent (held to AA), the logo. */
  look: Look;
  accent: string | null;
  logo: string | null;
  /** P8 A: the school's one line above every customer screen, or null. */
  announcement: string | null;
}

export const LOOKS = ["classroom", "soft", "editorial"] as const;
export type Look = (typeof LOOKS)[number];

/** `minor`: old enough for the school, and under the age of majority. */
export type AgeAnswer = "adult" | "minor";

export interface NewAccount {
  name: string;
  email: string;
  language: string;
  /** The code of an invitation to a company's seat, which opens an account where the school's own door is shut too. */
  seat?: string;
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
  /** How their certificates print their name (D53): initials unless they chose the full name. */
  certificateName: "initials" | "full";
  /** In a class of a school year (`classes.year_level_id`): a school's student, who sees the school's menus. */
  inSchool: boolean;
  /** Follows a student's learning (a guardian link of theirs): the guardian's menus, G1 and G2 (slice 8). */
  guards: boolean;
}

/** A student a guardian follows (G1's switcher). */
export interface WardCard {
  id: string;
  name: string;
  /** The class of the school year, e.g. "Teen B1". */
  className: string | null;
  /** The school year, e.g. "2026/27". */
  year: string | null;
}

/** One student, as their guardian sees them: read-only (G1, G2). */
export interface WardView {
  student: WardCard;
  /** The next class from now, its room, and whether a change touches it. */
  next: { startsAt: string; endsAt: string; room: string | null; changed: boolean } | null;
  /** Whether a class is today. */
  classToday: boolean;
  /** The next class days (an absence note's choices). */
  classDays: string[];
  changes: ClassChange[];
  notices: Notice[];
  /** Open work this week, not handed in. */
  due: { id: string; title: string; dueAt: string; started: boolean }[];
  /** Released marks, newest first. */
  grades: { id: string; title: string; mark: number; outOf: number | null; scale: GradeScale }[];
  reportCards: ReportCardView[];
  /** When this term's report card is published, if the school says. */
  nextReportBy: string | null;
  /** Purchases the student asked this guardian to approve. */
  approvals: { id: string; title: string; price: number; currency: string; askedAt: string }[];
  /** Per class day, newest first; `note` is the absence note's reason, `mine` when this guardian sent it. */
  attendance: { on: string; mark: "present" | "absent" | "excused" | "late"; note: string | null; mine: boolean }[];
  /** Absence notes this guardian sent, with who saw them. */
  absenceNotes: { id: string; from: string; to: string; reason: string; sentAt: string; seenBy: string | null }[];
  invoices: MyInvoice[];
  /** The student's staff threads this guardian gets in copy (a minor's). */
  conversations: Conversation[];
  /** Whom an absence note goes to: the class's teacher. */
  teacher: string | null;
}

/** F: the week the summary e-mail links to. */
export interface WardWeek {
  student: WardCard;
  from: string;
  to: string;
  present: number;
  classes: number;
  handedIn: number;
  due: string[];
  grades: { title: string; mark: number; outOf: number | null }[];
  changes: ClassChange[];
}

/** A guardian invitation's page (P2 A), opened from its e-mail. */
export interface GuardianInvite {
  student: string;
  school: string;
  /** Ended: ask the school for a new one. */
  ended: boolean;
  /** Once the e-mail is proved: who decides next (a minor's office, an adult student), and when it was proved. */
  proved: { on: string; waitingFor: "office" | "student" } | null;
}

export type CodeResult = { ok: true } | { ok: false; triesLeft: number };

/** Why a sign-in step failed, in the words the screen has for it. */
export type SignInProblem = "too-soon" | "no-mail" | "locked" | "expired" | "wrong" | "offline" | "elsewhere" | "closed" | "too-many" | "other";

/** Adminium refused a withdrawal (LA26): `window`, `no-right`, `not-paid` or `already`. */
export class WithdrawRefused extends Error {
  readonly reason: string;
  constructor(reason: string) {
    super(reason);
    this.reason = reason;
  }
}

/** A withdrawal by anybody, with no sign-in: what they typed. */
export interface WithdrawForm {
  name: string;
  /** The course or membership, in their own words. */
  contract: string;
  email: string;
}
export interface NoticeReceipt extends WithdrawForm {
  number: string | null;
  receivedAt: string;
}
/** A membership's cancellation by anybody, with no sign-in (§ 312k BGB). */
export interface CancelForm {
  kind: "ordinary" | "extraordinary";
  reason: string | null;
  name: string;
  email: string;
  /** Which membership, in their own words; "" for the one they have. */
  contract: string;
  /** The wished end (`YYYY-MM-DD`), or null for the earliest possible. */
  endsOn: string | null;
}
export interface CancelReceipt extends CancelForm {
  receivedAt: string;
  /** The address the confirmation went to, half hidden. */
  sentTo: string;
}
/** Sent too often from one address or one place: nothing was kept. */
export class TooMany extends Error {}
/** In test mode a guardian's yes is not taken: the purchase Adminium makes of it is a real one. */
export class NotInTestMode extends Error {}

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
  /**
   * The moment the screens count from, in ms: the real clock, or the sample
   * school's morning (Tue 13 Oct 2026, 09:20 Lisbon: `SAMPLE_MOMENT`), so its
   * dated rows read as the comps draw them.
   */
  now(): number;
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
  /** How old they are, as they say it: of age, or a minor from the minimum age on. Somebody younger writes nothing. */
  confirmAge(answer: AgeAnswer): Promise<void>;
  /**
   * Too young, said once signed in. An account they made themselves that holds nothing is erased (`erased`); one the
   * school made stays, and its list says so (`told`). Signed out either way.
   */
  tooYoung(): Promise<"erased" | "told">;
  /** Ask for an account (`sign_ups`). The same answer whether the address is known or new; the code is asked for next. */
  makeAccount(asked: NewAccount): Promise<void>;
  /** Take the company's seat they were invited to. False where the invitation is for another address, used or taken back. */
  takeSeat(id: string): Promise<boolean>;
  signOut(): Promise<void>;
  signOutEverywhere(): Promise<void>;
  /**
   * "Keep me signed in on this device" (S6): the school's limits, at most 30
   * days and 7 idle (LA13).
   */
  keepSignedIn(on: boolean): Promise<void>;

  // ── the catalogue (slice 1: S1, S2, S3, S17, S18) ──
  /** Published courses, offers on sale, active plans, programmes and terms. */
  catalogue(): Promise<Catalogue>;
  /** A course's outline: module and lesson titles, never a body (LA24). */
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

  // ── enrol (slice 2: S4, S5) ──
  /** Whether a plan can be joined online now (`memberships.available`): false while no live payment service is on. */
  joinOnline(): Promise<boolean>;
  /** Whether the school takes a payment for a course on its pages now (a payment service is on, or a rehearsal runs). */
  paysOnline(): Promise<boolean>;
  /** The learner's memberships (`memberships.mine`), with the credits left where the source can say (LA1). */
  memberships(): Promise<MyMembership[]>;
  /**
   * Join a plan (`memberships.start`): the payment page to go to, or null when it began at once. Only with the
   * learner's consent from S4: the terms ticked (no call is made without), and the start-now line where it was drawn.
   */
  joinPlan(planId: string, lang: string, consent: JoinConsent): Promise<string | null>;
  /** Whether a course's class is full and how many wait: null where the source can't say (a class is a course's child, LA24). */
  places(courseId: string): Promise<Places | null>;
  joinWaitingList(courseId: string, classId: string): Promise<void>;
  /** G1's students (active links; LA10). */
  wards(): Promise<WardCard[]>;
  /** One student, read-only (G1, G2; LA10). */
  ward(studentId: string): Promise<WardView>;
  /** F: the week before `weekOf`'s Monday, or the one that holds it (LA10). */
  wardWeek(studentId: string, weekOf: string): Promise<WardWeek>;
  /** Approve and pay (a payment page's address, or null when it is not payable online now), or decline (LA10, the purchase door). */
  answerApproval(approvalId: string, approve: boolean, lang: string): Promise<string | null>;
  /** E: tell the class's teacher and the office the student will be absent (LA10). */
  sendAbsence(studentId: string, on: string, reason: "absent" | "family" | "other", note: string): Promise<{ sentAt: string; to: string | null }>;
  /** P2 A: an invitation's page (null: no such invitation; LA10). */
  invitation(token: string): Promise<GuardianInvite | null>;
  /** P2 A: send a code to the invited e-mail (only that address; LA10). */
  proveInviteEmail(token: string, email: string): Promise<void>;
  /** P2 A: the code; right → the invitation with `proved` (LA10). */
  checkInviteCode(token: string, code: string): Promise<GuardianInvite | CodeResult>;
  /** The guardian who approves a minor's purchases (G1), or null (LA10: an active link that reaches them). */
  guardian(): Promise<{ name: string } | null>;
  /**
   * Enrol by one way (S5): buy or a bundle (the purchase door), free (LA1),
   * a credit (LA1), a plan (LA60), or ask a guardian (LA10). Paying in parts
   * waits on the app's own parts; the sample holds each for the visit.
   */
  enrol(request: EnrolRequest): Promise<EnrolDone>;

  // ── today, schedule, live (slice 3: S7, S15, S16) ──
  /** The learner's certificates (S7's Finished, S14). */
  certificates(): Promise<MyCertificate[]>;

  // ── account (slice 7: S20, S20m, S21, S23) ──
  /** S20 Details: the learner's name and language. Served (`people` PATCH). */
  saveDetails(name: string, language: string | null): Promise<void>;
  /** S20 Who follows my learning (LA10). */
  guardianLinks(): Promise<GuardianLinkView[]>;
  /** Accept or decline a guardian's request (S20; LA10). */
  answerGuardian(linkId: string, accept: boolean): Promise<void>;
  /** An adult ends a guardian's access at once (S20s End; LA10). */
  endGuardian(linkId: string): Promise<void>;
  /** S20 Devices kept signed in (LA13). */
  devices(): Promise<DeviceView[]>;
  /** S20 My data: the learner's own rows, as the file Adminium hands out (LA25: a zip; the sample's JSON). */
  myData(): Promise<{ blob: Blob; filename: string }>;
  /** What stands in the way of erasing the account: a membership still paid for, or null. Unread: `MembershipsUnread`. */
  stillPaying(): Promise<StillPaying | null>;
  /** S20 Ask to erase my account (Adminium's forget). Never sent while a membership is paid for: `StillPays`. */
  forgetMe(): Promise<void>;
  /** S20m Purchases, the learner's own. Served. */
  purchases(): Promise<PurchaseView[]>;
  /**
   * Withdraw from a membership within its 14 days (`memberships.withdraw`): it ends now, and Adminium gives back the
   * unused days, or all of it when the member had not asked to start at once. One already ended may be withdrawn from
   * too. What comes back: `due` something, `nothing` more, or `pending` once a payment still at the bank has arrived.
   * A refusal is `WithdrawRefused`.
   */
  withdrawMembership(id: string): Promise<"due" | "nothing" | "pending">;
  /** S20m / S20s withdrawals already asked for. Served. */
  withdrawals(): Promise<WithdrawalView[]>;
  /**
   * S20s Withdraw now (LA26): the buyer's own declaration under `name`; Adminium writes the withdrawal, closes the
   * course and starts the refund. A refusal (past the days, no right, withdrawn already) is `WithdrawRefused`.
   */
  withdraw(purchaseId: string, name?: string, language?: string): Promise<WithdrawalView>;
  /**
   * A withdrawal by anybody, signed in or not (§ 356a BGB): kept for the office as typed, the receipt goes by e-mail.
   * `key`: the same press sent twice is one. Sent too often: `TooMany`.
   */
  withdrawNotice(notice: WithdrawForm, language: string, key: string): Promise<NoticeReceipt>;
  /**
   * A membership's cancellation by anybody, signed in or not (§ 312k BGB, Adminium's own form): the same answer for every
   * address; the one membership it matches ends at its earliest, and anything else is looked at. Too often: `TooMany`.
   */
  cancelByForm(form: CancelForm, language: string): Promise<CancelReceipt>;
  /** S20m Invoices addressed to the learner, with their credit notes: the Fees part's, read by the person's own row. */
  invoices(): Promise<MyInvoice[]>;
  /** Who the person's invoices are made out to; null where the school makes none (no Fees part). */
  billing(): Promise<Billing | null>;
  saveBilling(billing: Billing): Promise<void>;
  /** The printed invoice, as Adminium draws it for whom it bills (an invoice with an `id`). */
  invoicePaper(paper: FeePaper, lang: string): Promise<Paper>;
  /** S20s Cancel: ends at the close of what was paid. Answers a page to send the person to, or null. */
  cancelMembership(id: string, lang: string): Promise<string | null>;
  undoCancel(id: string): Promise<string | null>;
  /** Change plan from the next renewal. */
  changePlan(id: string, planId: string): Promise<string | null>;
  /** Change card: the payment service's page. */
  manageCard(id: string, lang: string): Promise<string | null>;
  /**
   * P8 the owner's legal texts, newest published version: each kind written, in the language it was written in
   * (never translated). Legal notice, privacy, terms and withdrawal are Adminium's (`legal()`); accessibility waits
   * on LA14.
   */
  legal(): Promise<LegalShelf>;
  /** D49 the name behind a referral link (`/r/<code>`), for the visitor's consent line; null for no such link. */
  referrer(code: string): Promise<string | null>;
  /** D49 the visitor allowed it: the click is kept on the server, then the cookie that names it is set. */
  allowReferral(code: string): Promise<void>;
  /** Whether the learner bought seats (S21) or refers people (S23): the avatar menu's extra items. */
  accountRoles(): Promise<{ team: boolean; affiliate: boolean }>;
  /** S21 the seats a company bought (LA6). */
  team(): Promise<TeamView | null>;
  inviteSeat(email: string): Promise<void>;
  removeSeat(holderId: string): Promise<void>;
  /** S23 the learner's referral link and lines: with Earnings, each line Earnings wrote for them, with its amount (LA54). */
  referrals(): Promise<ReferralsView | null>;
  /** S23 the affiliate's tax details (D58), on their own row. */
  saveTax(details: TaxDetails): Promise<void>;

  // ── results (slice 6: S14, S14r, S22) ──
  /** S14: the released marks of each course the learner holds, on its scale. Served (`grades`, their items and categories). */
  grades(): Promise<CourseGrades[]>;
  /** S14r: the learner's published report cards. Served. */
  reportCards(): Promise<ReportCardView[]>;
  /** S22: one certificate by its code, for anyone. Served; the name waits on its formula (D53). */
  checkCertificate(code: string): Promise<CertificateCheck | null>;
  /**
   * The learner's week between two days (S7, S15): their classes' sessions,
   * their work due, the changes to their timetable and their classes'
   * announcements: rows under a course and a class, read through them (LA1, T14's notices).
   */
  agenda(from: string, to: string): Promise<Agenda>;
  /** One session's panel beside the meeting (S16): LA1 and LA3 (its recording). */
  liveSession(sessionId: string): Promise<LiveSession>;
  /** The code the teacher shows on screen: present (S16). False for a wrong code. LA1. */
  sendSessionCode(sessionId: string, code: string): Promise<boolean>;
  /** Ask the teacher during the session (S16). LA1. */
  askLive(sessionId: string, text: string): Promise<void>;
  /** The private calendar link (S15f), and a new one in its place. LA7. */
  calendarFeed(): Promise<string>;
  resetCalendarFeed(): Promise<string>;

  // ── lesson and talk (slice 4: S8, S9, S10, S19) ──
  /** A lesson the learner holds (S8): its place in the course, media, resume point and locks. LA1 + LA3. */
  lesson(lessonId: string): Promise<LessonView>;
  /** Where the video stopped; answers whether the lesson is finished with it. */
  savePosition(lessonId: string, seconds: number): Promise<boolean>;
  /** So many seconds more with a film another site plays, which tells no place; answers as `savePosition`. */
  addTime(lessonId: string, seconds: number): Promise<boolean>;
  /** The learner's own tick (progress, never money): it finishes a lesson with no film and no check. */
  markDone(lessonId: string, done: boolean): Promise<void>;
  /** The learner's own notes on a lesson. LA1. */
  notes(lessonId: string): Promise<LessonNote[]>;
  addNote(lessonId: string, atSecond: number | null, body: string): Promise<void>;
  editNote(noteId: string, body: string): Promise<void>;
  deleteNote(noteId: string): Promise<void>;
  /** A course's questions (on lessons) or its class discussion (S9). LA1. */
  posts(courseId: string, kind: "lesson" | "class"): Promise<Post[]>;
  ask(courseId: string, lessonId: string | null, body: string): Promise<void>;
  reply(postId: string, body: string): Promise<void>;
  report(postId: string, reason: ReportReason, note: string): Promise<void>;
  /** The learner's study rooms (S10). LA1. */
  rooms(): Promise<Room[]>;
  postToRoom(roomId: string, body: string): Promise<void>;
  /** Messages with the school (S19): served today. */
  conversations(): Promise<Conversation[]>;
  sendMessage(conversationId: string, body: string): Promise<void>;
  startConversation(subject: string, courseId: string | null, body: string): Promise<string>;

  // ── work (slice 5: S11, S12, S13) ──
  /** The learner's work across the courses they hold, due soonest first (the school's Work). LA1. */
  workList(): Promise<WorkItem[]>;
  /** S11: the brief, the learner's own due time, their draft or hand-in, and the released mark. LA1. */
  work(assignmentId: string): Promise<WorkView>;
  /** Returns when the draft was saved. LA1. */
  saveDraft(assignmentId: string, body: string): Promise<string>;
  /**
   * Hands the text in, with new files (a picked `File`, or a name on the sample); late when the due time has passed (and
   * the brief allows it). The draft's own files stay with it (LA50).
   */
  handIn(assignmentId: string, body: string, files: readonly WorkFile[]): Promise<{ late: boolean }>;
  /** Asks the teacher for more time: served today (`extensions`). */
  askExtension(assignmentId: string, until: string): Promise<void>;
  /** S12: the paragraphs the learner was given to review, without their authors, and the feedback sent (LA35). */
  peerReview(assignmentId: string): Promise<PeerView>;
  sendFeedback(peerAssignmentId: string, answers: readonly string[], improve: string): Promise<void>;
  /** S13: the quiz's rules and the learner's attempts. LA4. */
  quiz(assignmentId: string): Promise<QuizView>;
  /** Starts the next attempt: the questions drawn, the end time fixed by the school's clock. LA4. */
  startAttempt(assignmentId: string): Promise<AttemptStart | AttemptRefused>;
  saveAnswer(attemptId: string, n: number, value: QuizAnswer): Promise<void>;
  handInAttempt(attemptId: string): Promise<AttemptSummary>;
}

/** A piece of work: everything on the agenda but a session. */
export type WorkItem = Exclude<AgendaItem, { kind: "session" }>;

/** A file handed in with work: the picked file itself, or its name where nothing is uploaded (the sample). */
export type WorkFile = string | File;

export interface WorkView {
  id: string;
  /** The course's scale and pass mark (S11 "Marked on the course's scale"). */
  scale: GradeScale;
  passMark: number | null;
  courseId: string;
  courseTitle: string;
  title: string;
  /** Markdown. */
  instructions: string | null;
  dueAt: string | null;
  /** More time the teacher gave this learner, or asked for. */
  extension: { until: string; state: "asked" | "granted" | "refused" } | null;
  points: number | null;
  lateAllowed: boolean;
  submission: { state: "draft" | "handed_in" | "returned" | "graded"; body: string; savedAt: string | null; handedInAt: string | null; late: boolean; files: string[] } | null;
  /** The released mark (S11s Graded). */
  grade: { mark: number | null; outOf: number | null; comment: string | null; by: string | null } | null;
}

export interface PeerView {
  assignmentId: string;
  title: string;
  endsAt: string | null;
  /** The paragraphs to review, in order; `sent` once feedback went. `files` are named "File 1.pdf", never by the author (T18). */
  items: { id: string; body: string; sent: boolean; files: string[] }[];
  /** The rubric's questions and their answers (feedback, never a mark: D7). */
  questions: { text: string; levels: string[] }[];
}

export type QuizAnswer = number | number[] | string;

export interface QuizQuestion {
  n: number;
  kind: "single" | "multiple" | "short" | "essay";
  points: number;
  text: string;
  options?: string[];
}

export interface AttemptSummary {
  id: string;
  n: number;
  state: "open" | "handed_in" | "scored" | "graded" | "void";
  score: number | null;
  scoreOf: number | null;
  essayWaiting: boolean;
  handedInAt: string | null;
  endsAt: string | null;
  late: boolean;
}

export interface QuizView {
  id: string;
  courseId: string;
  title: string;
  /** The limit with this learner's extra time, and without. */
  minutes: number | null;
  baseMinutes: number | null;
  extraTime: number | null;
  attempts: number;
  taken: AttemptSummary[];
  opensAt: string | null;
  closesAt: string | null;
  reveal: "after_close" | "after_hand_in" | "never";
  /** How many questions a teacher marks (essays), when the source can say. */
  teacherMarked: number[] | null;
  /** Drawn from a pool. */
  pool: { draw: number; of: number } | null;
}

export interface AttemptStart {
  attempt: AttemptSummary;
  questions: QuizQuestion[];
  answers: Record<number, QuizAnswer>;
}

export interface AttemptRefused {
  refused: "not_open" | "closed" | "no_attempts" | "session_ends";
  opensAt?: string;
}

export interface LessonStep {
  id: string;
  title: string;
  state: "done" | "now" | "open" | "locked";
  opensAt: string | null;
}

/**
 * A lesson's film on a live install, played by Adminium's lesson player: a file, or a film on the school's video
 * service (HLS). The player asks for the link itself when it is pressed, and again before it ends.
 */
export interface LessonFilm {
  id: string;
  /** The signed link of one media row: the film's, or a captions file's. */
  link(mediaId: string): Promise<PublicMediaLink>;
  /** The lesson's captions files, each with its language (BCP 47). */
  captions: { id: string; language: string }[];
}

export interface LessonView {
  id: string;
  courseId: string;
  courseTitle: string;
  title: string;
  /** Markdown, the lesson's text (Overview). */
  body: string | null;
  module: { title: string; position: number };
  /** The module's lessons, and the next module's first lesson when it is locked. */
  steps: LessonStep[];
  nextLocked: { module: string; opensAt: string } | null;
  /** `embed`: a YouTube or Vimeo film, as its player's own address, for a frame. */
  video: { seconds: number | null; url: string | null; captions: string | null; film: LessonFilm | null; embed: string | null } | null;
  files: { name: string; url: string | null }[];
  /** The captions file, shown as the transcript. */
  transcript: string | null;
  /** Resume at (seconds), from the school, on any device. */
  position: number;
  done: boolean;
  /** How it is finished: the learner's tick, its film watched, its check passed. */
  finish: Finish;
  /** Finished by the learner's own tick alone, so it may be taken back. */
  ticked: boolean;
  /** A film nobody said the length of: it can't be finished yet. */
  lacksLength: boolean;
  /** Opens later (S8s Locked). */
  opensAt: string | null;
  /** Finish another lesson first (S8s Prerequisite). */
  needs: { id: string; title: string } | null;
  previousId: string | null;
  nextId: string | null;
}

export interface LessonNote {
  id: string;
  atSecond: number | null;
  body: string;
}

export type ReportReason = "off_topic" | "rude" | "unsafe" | "other";

export interface Post {
  id: string;
  by: string;
  mine: boolean;
  at: string;
  lessonId: string | null;
  /** "Unit 4 · Making polite requests". */
  lesson: string | null;
  body: string;
  /** Hidden by the teachers: only its author sees it, with the reason. */
  hidden: { reason: string | null } | null;
  answer: { by: string; role: "teacher" | "assistant" | null; body: string; at: string } | null;
}

export interface Room {
  id: string;
  name: string;
  members: number;
  meetingLink: string | null;
  posts: { id: string; by: string; at: string; body: string; mine: boolean }[];
}

export interface Conversation {
  id: string;
  subject: string;
  /** Who writes for the school: a name, or null for the school as a whole. */
  with: string | null;
  open: boolean;
  copiesGuardian: boolean;
  messages: { id: string; mine: boolean; by: string | null; body: string; at: string; read: boolean }[];
}

export interface GuardianLinkView {
  id: string;
  name: string;
  /** asked: waiting for the learner's answer; waiting: for the office; active; ended. */
  state: "asked" | "waiting" | "active" | "ended";
  since: string | null;
  endedOn: string | null;
  endedByMe: boolean;
  /** Confirmed by the office (a minor's link): the learner cannot end it. */
  byOffice: boolean;
  /** A minor's guardian also gets copies of staff messages. */
  copies: boolean;
}

export interface DeviceView {
  id: string;
  kind: "laptop" | "smartphone";
  name: string;
  thisDevice: boolean;
  keptUntil: string | null;
  lastSeen: string | null;
}

export interface PurchaseView {
  id: string;
  title: string;
  courseId: string | null;
  kind: string;
  boughtAt: string;
  price: number;
  currency: string;
  parts: number;
  partsPaid: number;
  /** The last payment (a part's amount and day), where the source can say. */
  lastPaid: { amount: number; on: string } | null;
  /** When the next part is due, where the source can say. */
  nextPartOn: string | null;
  /** "While Tessera offers it": null; a live course: its last day. */
  until: string | null;
  refundRule: string | null;
  /** Finished: the course is done (a certificate, or all lessons). */
  finished: boolean;
  /** Inside its 14 days of the payment and with the right kept: the day the right ends. */
  withdrawUntil: string | null;
  startNow: string | null;
  /** What a withdrawal now gives back and keeps (a service started at once keeps the sessions had, D55). */
  refund: number;
  kept: number;
  sessionsHad: number | null;
  sessionsOf: number | null;
}

export interface WithdrawalView {
  id: string;
  purchaseId: string;
  title: string;
  receivedAt: string;
  refundBy: string;
  kind: string;
  sessionsHad: number | null;
  sessionsOf: number | null;
  kept: number;
  refund: number;
  refundedAt: string | null;
  state: "received" | "refunded" | "refused";
}

/** A printed paper of the Fees part: an invoice, or a credit note on one. */
export interface FeePaper {
  id?: string;
  no: string;
  credit?: true;
}

export interface MyInvoice {
  /** Live: the invoice's key; an invoice without one has no printed paper to open. */
  id?: string;
  no: string;
  what: string;
  amount: number;
  /** `void`: the school took it back; nothing is owed on it. */
  state: "paid" | "due" | "void";
  due: string | null;
  paid: string | null;
  /** Live: what is still to pay, the student it is for (a person key), and the credit notes on it. */
  balance?: number;
  student?: string | null;
  credits?: { id?: string; no: string; amount: number; date: string | null; why: string | null }[];
  /** D38: unpaid, and the school pauses the student's access once it is past its due day, until it is paid. */
  pauses?: boolean;
}

export interface TeamView {
  company: string;
  course: string;
  seats: number;
  holders: { id: string; name: string; status: "not_started" | "started" | "finished" }[];
  invites: { id: string; email: string; sent: string }[];
}

export interface ReferralsView {
  link: string;
  /** `title`: the course sold, where the source can say (never who bought). */
  lines: { id: string; on: string; own: boolean; title: string | null; amount: number | null; payableFrom: string | null; why: string | null }[];
  taxGiven: boolean;
  /** The tax details they gave (D58), to read back and change. */
  tax?: TaxDetails;
}

/** An affiliate's tax details (D58), asked before the first payout. */
export interface TaxDetails {
  name: string;
  country: string;
  id: string;
  address: string;
  business: boolean;
}

export interface CourseGrades {
  courseId: string;
  title: string;
  scale: GradeScale;
  passMark: number | null;
  categories: { name: string; weight: number | null }[];
  /** In the gradebook's order; `mark` null is "Not yet". */
  items: { id: string; title: string; category: string | null; mark: number | null; outOf: number | null; comment: string | null }[];
  /** Work handed in and waiting for a teacher's mark ("Unit 4 check: the essay…"). */
  waiting: string[];
}

export interface ReportCardView {
  id: string;
  title: string;
  /** The class it reports on ("Teen A2"), where the source can say. */
  className: string | null;
  scale: GradeScale;
  passMark: number | null;
  lines: { area: string; mark: number | null; comment: string | null }[];
  attendance: number | null;
  comment: string | null;
  outcome: string | null;
  /** The teacher's name, where the source can say (the public side reads no staff names). */
  teacher: string | null;
  publishedAt: string | null;
}

export interface CertificateCheck {
  title: string;
  courseTitle: string | null;
  issuedOn: string;
  /** The last day it is valid (T18), or null: it never expires. */
  expiresOn: string | null;
  revokedAt: string | null;
  /** As the student chose (D53), or null where the source cannot say yet. */
  name: string | null;
  initials: boolean;
}

export interface MyCertificate {
  courseId: string | null;
  title: string;
  /** The holder's name as it is on it: kept from the day it was given, initials or in full as they chose. */
  holder: string;
  issuedOn: string;
  code: string | null;
  revoked: boolean;
  /** The last day it is valid (T18), or null: it never expires. */
  expiresOn: string | null;
  revokedAt: string | null;
  /** The school's reason, which the student is told (T18). */
  revokedReason: string | null;
}

/** One dated thing in the learner's week. */
export type AgendaItem =
  | { kind: "session"; id: string; courseId: string; className: string; n: number; startsAt: string; endsAt: string; recorded: boolean; online: boolean; room: string | null }
  | { kind: "work"; id: string; courseId: string; title: string; dueAt: string; draftSaved: boolean; handedIn: boolean }
  | { kind: "peer"; id: string; courseId: string; title: string; dueAt: string; left: number; of: number }
  | { kind: "quiz"; id: string; courseId: string; title: string; dueAt: string; attemptsLeft: number; nextAttempt: number; minutes: number | null; extraTime: boolean };

export interface ClassChange {
  kind: "room" | "substitute" | "time" | "cancelled";
  on: string;
  className: string;
  /** The new room, and the slot's usual one. */
  room: string | null;
  usualRoom: string | null;
  /** Who teaches instead. */
  teacher: string | null;
}

export interface Notice {
  from: string;
  body: string;
  at: string;
}

export interface Agenda {
  items: AgendaItem[];
  changes: ClassChange[];
  notices: Notice[];
  /** A minor's staff messages go in copy to the guardian (S7c's line): their name, or null. */
  copyTo: string | null;
}

export interface LiveSession {
  id: string;
  n: number;
  className: string;
  startsAt: string;
  endsAt: string;
  recorded: boolean;
  /** Days the recording is kept. */
  keepDays: number | null;
  meetingLink: string | null;
  agenda: { title: string; now: boolean }[];
  /** A quiz the teacher opened live. */
  quiz: { title: string; questions: number | null; minutes: number | null; by: string; /** Its assignment row (S13), when it has one. */ assignmentId: string | null } | null;
  materials: { name: string; url: string | null }[];
  /** The recording, once it is up. */
  recording: { url: string | null; removeOn: string | null } | null;
  /** The learner's attendance once the code was sent. */
  present: boolean;
}

/** One membership of the learner's, as S2, S4, S5 and S20 read it. */
export interface MyMembership {
  id: string;
  planId: string;
  /** Gives access now. */
  current: boolean;
  /** Cancelled and ending at `endsAt`. */
  ending: boolean;
  /** Already ended: it may still be withdrawn from within its days. */
  over: boolean;
  paidThrough: string | null;
  endsAt: string | null;
  /** Credits left this period, where the source can say (LA1): null otherwise. */
  creditsLeft: number | null;
  renewsAt: string | null;
  /** When a cancel asked now would end it; null when it cannot be cancelled. */
  cancelTakesAt: string | null;
  /** A plan booked for the next renewal. */
  nextPlanId: string | null;
  /** The last day it can be withdrawn from; null when it no longer can. */
  withdrawUntil: string | null;
  /** That day is a renewal's (the UK's cooling-off), so only the renewed period's unused days come back. */
  renewalOnly: boolean;
  can: { cancel: boolean; undo: boolean; change: boolean; manage: boolean };
}

export interface Places {
  classId: string;
  full: boolean;
  /** People on the waiting list. */
  waiting: number;
  /** The learner is on it. */
  mine: boolean;
}

export type EnrolRequest =
  | { way: "buy"; offerId: string; parts: boolean; startNow: boolean; lang?: string }
  | { way: "free"; courseId: string }
  | { way: "credit"; courseId: string; membershipId: string }
  | { way: "membership"; courseId: string; membershipId: string }
  | { way: "guardian"; offerId: string };

/** What an enrolment left: a purchase's record (S5 Confirmed), a course opened, or a guardian asked. */
export type EnrolDone =
  | { kind: "paid"; offerId: string; amount: number; at: string; startNow: boolean | null; withdrawUntil: string | null }
  | { kind: "opened"; courseId: string }
  | { kind: "asked"; guardian: string }
  /** The payment service's page to go to. */
  | { kind: "page"; url: string };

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
  /** When the last lesson was finished. It stays so, also once the school adds a lesson. */
  finishedAt: string | null;
}

/** Finished once is finished; a course all of whose lessons are done counts as it, also where no day was kept. */
export const isFinished = (h: Holding): boolean => h.finishedAt !== null || (h.lessonsOf !== null && h.lessonsOf > 0 && h.lessonsDone !== null && h.lessonsDone >= h.lessonsOf);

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

/** The legal band's five pages (P8 B), in its order. */
export const LEGAL_KINDS = ["notice", "privacy", "terms", "withdrawal", "accessibility"] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];

/** One legal text: the owner's Markdown and the language it is written in (a BCP 47 tag; null when not said). */
export interface LegalText {
  body: string;
  language: string | null;
}

/** P8 the published legal texts: only the kinds written; a page that is empty has no link (P8 B). */
export interface LegalShelf {
  version: number | null;
  publishedAt: string | null;
  texts: Partial<Record<LegalKind, LegalText>>;
}

/** What the learner agreed to on S4 before Join: the school's terms (always), and to start at once (the start-now tick). */
export interface JoinConsent {
  terms: true;
  earlyStart: boolean;
}
