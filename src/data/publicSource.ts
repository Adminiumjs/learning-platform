/**
 * The port over the public client, on the school's browser key (connected and
 * hosted builds). Each read and write goes through an entry of
 * `src/manifest/public.ts`; a door that waits (`doors.ts`) throws `WaitingDoor`.
 */
import { PublicApiError, type PublicClient } from "@adminiumjs/public-client";

import { schoolOf } from "./schoolRow.ts";
import { SignInError, WaitingDoor, type CodeResult, type LearnerPort, type Me } from "./port.ts";

/** A sign-in refusal, in the screen's words. */
export function problemOf(error: unknown): SignInError {
  if (error instanceof SignInError) return error;
  if (!(error instanceof PublicApiError)) return new SignInError("other");
  if (error.elsewhere !== null) return new SignInError("elsewhere", error.elsewhere.home);
  switch (error.code) {
    case "PUBLIC_CODE_TOO_SOON":
      return new SignInError("too-soon");
    case "PUBLIC_CODE_UNAVAILABLE":
      return new SignInError("no-mail");
    case "PUBLIC_CODE_LOCKED":
    case "PUBLIC_CLAIM_LOCKED":
    case "PUBLIC_CODE_LIMIT":
    case "PUBLIC_RATE_LIMITED":
      return new SignInError("locked");
    case "PUBLIC_CODE_EXPIRED":
      return new SignInError("expired");
    case "PUBLIC_CODE_WRONG":
      return new SignInError("wrong");
    case "PUBLIC_NETWORK_UNAVAILABLE":
      return new SignInError("offline");
    default:
      return new SignInError("other");
  }
}

const rethrow = (error: unknown): never => {
  throw problemOf(error);
};

export function publicSource(client: PublicClient): LearnerPort {
  return {
    source: "public",
    school: async () => {
      const { data } = await client.list("settings", { limit: 1 });
      return schoolOf(data[0] ?? {});
    },
    // The public config names no modules yet (LA29): the visitor's and the creator's menus only.
    modules: async () => null,
    me: async (): Promise<Me | null> => {
      const who = await client.signedInAs();
      if (who === null) return null;
      const { data } = await client.list<Record<string, unknown>>("people", { limit: 1 });
      const row = data[0];
      if (row === undefined) return null;
      return {
        id: String(row["id"]),
        name: typeof row["name"] === "string" ? row["name"] : null,
        email: who.email,
        language: typeof row["language"] === "string" ? row["language"] : null,
        ageConfirmed: row["age_confirmed"] === true,
        minor: row["minor"] === true,
        // Read from the learner's classes in slice 3 (the school's menus wait on LA29 anyway).
        inSchool: false,
      };
    },
    requestLink: async (email, lang) => {
      await client.requestLink({ email: email.trim(), lang }).catch(rethrow);
    },
    verifyCode: async (email, code): Promise<CodeResult> => {
      const result = await client.verifyLinkCode({ email: email.trim(), code: code.replace(/\s/g, "") }).catch(rethrow);
      return result.ok ? { ok: true } : { ok: false, triesLeft: result.triesLeft };
    },
    openLink: async (token) => (await client.openLink(token).catch(rethrow)) !== false,
    confirmAge: async () => {
      const { data } = await client.list<Record<string, unknown>>("people", { limit: 1 });
      const id = data[0]?.["id"];
      if (id === undefined) throw new SignInError("other");
      await client.update("people", String(id), { age_confirmed: true });
    },
    signOut: () => client.signOut(),
    signOutEverywhere: () => client.signOutEverywhere(),
    keepSignedIn: async () => {
      throw new WaitingDoor(["LA13"]);
    },
  };
}
