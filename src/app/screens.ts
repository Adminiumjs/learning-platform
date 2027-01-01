/**
 * Which customer screen serves which doors (`src/manifest/doors.ts`), and so
 * which screens a build may offer. On the sample source every built screen is
 * offered; on the public source a screen whose doors wait on an engine change
 * (LA1, LA4, LA10…) stays out of the menus, so a learner never meets a dead
 * button. Each slice adds its screens here; `screens.test.ts` holds every name
 * to a door that exists.
 */
import { DOORS, type Door } from "../manifest/doors.ts";
import type { CustomerView } from "../surface-nav.ts";

export const SCREEN_DOORS: Record<CustomerView, readonly string[]> = {
  home: ["Courses (S1)"],
  signin: ["Send code (S6)", "Check code, keep me signed in (S6)", "Age question (S6)", "Make an account", "First visit"],
  seat: ["Take a seat"],
  // S2 reads what S1 and S18 read (the course row, its offers, the plans); its own door is the outline, a part (`SCREEN_PARTS`).
  course: [],
  compare: ["Compare the ways in (S18)"],
  programmes: ["Programme page (S3)", "Apply to a programme (S3)"],
  saved: ["Saved (S17)", "Save or unsave"],
  membership: ["Membership plans (S4)", "Membership"],
  // S5 serves one way at a time; each way is a part with its own door.
  enrol: [],
  // S7 is one entry in three shapes; the week it shows (academy, school) is a part.
  day: ["Today (S7, one entry, three shapes)"],
  // My learning is S7's creator shape, also the academy's Learn: the door is the one `day` names.
  learning: [],
  schedule: ["Schedule (S15)"],
  live: ["Live class panel (S16)", "Session code"],
  lesson: ["Lesson (S8)", "Save position", "Mark done", "Notes: add, edit, delete"],
  class: ["Discussion (S9)", "Ask or reply", "Report a post"],
  rooms: ["Study room (S10)", "Post to a room"],
  messages: ["Messages (S19)", "Write or reply"],
  // The school's Work list reads what S11 reads (LA1); S11 itself writes.
  work: ["Assignment (S11)"],
  assignment: ["Save draft", "Hand in, with files", "Ask for an extension"],
  peer: ["Peer review (S12)", "Send feedback"],
  grades: ["Grades and certificates (S14)"],
  account: ["Account (S20)", "Edit details", "My applications", "Ask to erase", "Sign out everywhere (S20)"],
  money: ["Purchases", "Cancel, undo", "Change plan from the next renewal", "Change card", "Withdraw (form)", "Withdraw from a membership"],
  team: ["Team seats (S21)", "Invite to a seat", "Remove or cancel an invite"],
  referrals: ["Referrals (S23)"],
  students: ["My students (G1)", "Approve and pay, or decline"],
  student: ["Student, read-only tabs (G2)"],
  week: ["Weekly summary"],
  invite: ["Invitation", "Prove e-mail (send code)", "Prove e-mail (check code)"],
  // P8: four of the band's pages are Adminium's legal texts; Accessibility is a part (LA14). Help is the app's own words.
  legal: ["Legal notice", "Privacy", "Terms", "Withdrawal"],
  help: [],
  // For anybody, signed in or not: the withdrawal and the membership's cancellation, linked from every page's foot.
  withdraw: ["Withdraw, no sign-in"],
  cancel: ["Cancel a membership, no sign-in"],
  report: ["Report card (print)"],
  check: ["Certificate check (S22)"],
  quiz: ["Quiz rules (S13)", "Start attempt", "Fetch a question", "Save an answer", "Hand in attempt", "Quiz result"],
};

/**
 * Parts of a screen that wait on their own door while the screen is offered:
 * drawn on the sample, left out on a connected build until the door is served.
 */
export const SCREEN_PARTS: Partial<Record<CustomerView, Record<string, string>>> = {
  course: { outline: "Course page (S2)", openStart: "Open course, no sign-in (S2 open)" },
  enrol: { checkout: "Start checkout (S5)", parts: "Pay in parts", free: "Enrol free", credit: "Use a credit", membership: "Start with a membership", waiting: "Join the waiting list", guardian: "Ask a guardian to approve" },
  // S7b and S7c read the week S15 reads (LA1); without it Today is My learning.
  day: { week: "Schedule (S15)" },
  schedule: { feed: "Calendar feed (ICS)", reset: "Reset the feed link" },
  // S16's "ask the teacher" is a post in the course's talk (LA35): the panel is offered without it.
  live: { ask: "Ask the teacher, live" },
  // S20's parts, each offered by its door: who follows (LA10), devices (LA13), the download (LA25); S20m's invoices (the Fees part) and withdrawing (LA26); S23's tax details.
  account: { follow: "Accept, decline or end a guardian link", devices: "Devices", download: "Download my data" },
  money: { invoices: "Invoices", withdraw: "Withdraw (confirm)" },
  referrals: { tax: "Tax details" },
  student: { absence: "Absence note" },
  legal: { accessibility: "Accessibility" },
  // A visitor from an affiliate's link: the cookie's consent line (D49, S23); Allow keeps the click on the server.
  home: { consent: "Referral consent (S23)" },
};

export const doorNamed = (name: string): Door | undefined => DOORS.find((d) => d.name === name);

/** The changes a screen's doors still wait on; empty when every door is served. */
export function waitsOf(view: CustomerView): string[] {
  const out = new Set<string>();
  for (const name of SCREEN_DOORS[view]) {
    const door = doorNamed(name);
    if (door !== undefined && "waits" in door) for (const w of door.waits) out.add(w);
  }
  return [...out];
}

export function offered(view: CustomerView, source: "sample" | "public"): boolean {
  return source === "sample" || waitsOf(view).length === 0;
}

/** Whether a part of a screen is drawn on this source (`SCREEN_PARTS`). */
export function partOffered(view: CustomerView, part: string, source: "sample" | "public"): boolean {
  const name = SCREEN_PARTS[view]?.[part];
  if (name === undefined || source === "sample") return true;
  const door = doorNamed(name);
  return door !== undefined && !("waits" in door);
}
