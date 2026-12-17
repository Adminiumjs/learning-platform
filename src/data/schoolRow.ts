import type { School } from "./port.ts";

const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/** The school, from its `settings` row (the public entry's columns). */
export function schoolOf(row: Record<string, unknown>): School {
  return {
    name: str(row["school_name"]) ?? "",
    mark: str(row["mark"]),
    address: str(row["address"]),
    email: str(row["email"]),
    phone: str(row["phone"]),
    zone: str(row["zone"]) ?? "UTC",
    currency: str(row["currency"]) ?? "EUR",
    language: str(row["language"]) ?? "en",
    minimumAge: typeof row["minimum_age"] === "number" ? row["minimum_age"] : 16,
    ageOfMajority: typeof row["age_of_majority"] === "number" ? row["age_of_majority"] : 18,
    tagline: str(row["tagline"]),
  };
}
