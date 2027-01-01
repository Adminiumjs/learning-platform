/**
 * A server whose clock a test moves on: loaded before Adminium (`--import`), it adds the milliseconds written in the file
 * `CONTRACT_CLOCK` names to what every `Date` says. Tests only.
 */
import { readFileSync } from "node:fs";

const file = process.env["CONTRACT_CLOCK"];
if (file !== undefined) {
  const Real = Date;
  let ahead = 0;
  let read = 0;
  const now = () => {
    const real = Real.now();
    if (real - read > 250) {
      read = real;
      try {
        ahead = Number(readFileSync(file, "utf8")) || 0;
      } catch {
        ahead = 0;
      }
    }
    return real + ahead;
  };
  globalThis.Date = new Proxy(Real, {
    construct: (target, args, as) => Reflect.construct(target, args.length === 0 ? [now()] : args, as),
    apply: () => new Real(now()).toString(),
    get: (target, key, as) => (key === "now" ? now : Reflect.get(target, key, as)),
  });
}
