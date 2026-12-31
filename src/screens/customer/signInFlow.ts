/**
 * S6's steps and checks, apart from the screen so they are tested without a
 * page. E-mail → the code and link (20 minutes, Adminium's) → signed in; a
 * learner who has never said they are at least the school's minimum age is
 * asked once (D15), and "No" signs them out with nothing of theirs kept. A device
 * that is kept signed in has no such steps: `CustomerApp` asks there.
 */
import type { Me, SignInProblem } from "../../data/port.ts";
import type { MessageKey } from "../../i18n/messages.ts";

export type Step = "email" | "code" | "opening" | "age" | "refused" | "done";

/** How long a link and its code work: Adminium's sign-in link (`sign-in-link.ts`), twenty minutes. */
export const CODE_MINUTES = 20;

export const looksLikeEmail = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
export const looksLikeCode = (s: string): boolean => /^\d{6}$/.test(s.replace(/\s/g, ""));

/** After a sign-in: the age question for someone who never answered it, else done. A minor's age is the office's (D16). */
export const afterSignIn = (me: Me | null): Step => (me !== null && !me.ageConfirmed && !me.minor ? "age" : "done");

export const PROBLEM_WORD: Record<SignInProblem, MessageKey> = {
  "too-soon": "signin.tooSoon",
  "no-mail": "signin.noMail",
  locked: "signin.locked",
  expired: "signin.expired",
  wrong: "signin.errCode",
  offline: "signin.offline",
  elsewhere: "signin.elsewhere",
  other: "signin.other",
};

/** Shown to the address with its local part cut: "a…@example.com" (S6's board). */
export function maskEmail(email: string): string {
  const at = email.trim().lastIndexOf("@");
  if (at < 1) return email.trim();
  return `${email.trim()[0]!}…${email.trim().slice(at)}`;
}
