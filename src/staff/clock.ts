/**
 * The moment a staff screen works at. On a live install it is now. The sample stands at the comps' moment, today at
 * 09:20 on the school's clock (Tue 13 Oct 2026, `CLOCK`), so the screens drawn from it read like the boards; a board
 * drawn at another moment (the live class at 19:05) passes its own.
 */
import { instantOfWall } from "./format.ts";
import type { StaffPort } from "./port.ts";

export function nowOf(port: StaffPort): string {
  if (port.source === "sample") return instantOfWall(`${port.today()}T09:20`, port.zone()) ?? new Date().toISOString();
  return new Date().toISOString();
}
