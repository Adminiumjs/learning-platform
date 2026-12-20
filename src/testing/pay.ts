/**
 * A pay link paid on Adminium's demo payment service, in a rehearsal (test mode), as the person who manages payments
 * drives it: the pay page's human check solved, a demo checkout started, the demo card told to succeed. What a learner
 * does on the service's page, with no account and no money (the engine's pay page and its demo backend).
 */
import { createHash } from "node:crypto";

import type { Caller } from "./contract-harness.ts";

/** The leading zero bits of sha256(salt + nonce), as Adminium's proof counts them. */
function zeroBits(salt: string, nonce: string): number {
  const digest = createHash("sha256").update(`${salt}${nonce}`).digest();
  let bits = 0;
  for (const byte of digest) {
    if (byte === 0) {
      bits += 8;
      continue;
    }
    bits += Math.clz32(byte) - 24;
    break;
  }
  return bits;
}

function solve(salt: string, difficulty: number): string {
  for (let n = 0; ; n += 1) if (zeroBits(salt, n.toString(36)) >= difficulty) return n.toString(36);
}

async function call<T>(staff: Caller, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: T }> {
  const res = await fetch(`${staff.base}${path}`, {
    method,
    headers: { origin: staff.base, ...staff.sessionHeaders(method), ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  return { status: res.status, body: (text === "" ? null : JSON.parse(text)) as T };
}

/**
 * Pay `payUrl` on the demo service; resolves with the payment attempt once the service says it succeeded (the record
 * moves after its event). The attempt is what a refund names.
 */
export async function payOnDemo(staff: Caller, payUrl: string): Promise<string> {
  const token = new URL(payUrl).pathname.split("/").filter((part) => part !== "").at(-1)!;
  const challenge = await call<{ id: string; salt: string; difficulty: number }>(staff, "GET", `/pay/api/${token}/challenge`);
  if (challenge.status !== 200) throw new Error(`the pay page's challenge: ${String(challenge.status)} ${JSON.stringify(challenge.body)}`);
  const started = await call<{ url: string }>(staff, "POST", `/pay/api/${token}/checkout`, { source: "demo" }, { "x-adminium-proof": `${challenge.body.id}.${solve(challenge.body.salt, challenge.body.difficulty)}` });
  if (started.status !== 200) throw new Error(`the demo checkout: ${String(started.status)} ${JSON.stringify(started.body)}`);
  const attempt = new URL(started.body.url, staff.base).pathname.split("/").filter((part) => part !== "").at(-1)!;
  const paid = await call<{ back: string }>(staff, "POST", `/pay/api/demo/${attempt}`, { action: "succeeds" });
  if (paid.status !== 200) throw new Error(`the demo card: ${String(paid.status)} ${JSON.stringify(paid.body)}`);
  // Back from the service's page: Adminium asks the service how it stands, and writes the payment down.
  const nonce = paid.body.back.split("?")[0]!.split("/").filter((part) => part !== "").at(-1)!;
  const back = await call(staff, "GET", `/pay/api/back/${nonce}`);
  if (back.status !== 200) throw new Error(`back from the service: ${String(back.status)} ${JSON.stringify(back.body)}`);
  return attempt;
}
