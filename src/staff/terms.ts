/** Terms as the staff screens read them. */
import type { Row } from "./port.ts";

const str = (v: unknown) => String(v ?? "");

/** The term on show: the one today falls in, else the last that started, else the first. */
export function currentTerm(terms: Row[], today: string): Row | null {
  const sorted = [...terms].sort((a, b) => str(a["starts_on"]).localeCompare(str(b["starts_on"])));
  return sorted.find((t) => str(t["starts_on"]) <= today && today <= str(t["ends_on"])) ?? [...sorted].reverse().find((t) => str(t["starts_on"]) <= today) ?? sorted[0] ?? null;
}
