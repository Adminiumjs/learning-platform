import { heldAccent } from "../lib/accent.ts";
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
    signUp: row["sign_up"] === "anybody",
    keepYears: typeof row["keep_years"] === "number" ? row["keep_years"] : 5,
    tagline: str(row["tagline"]),
    vatRate: typeof row["vat_rate"] === "number" ? row["vat_rate"] : typeof row["vat_rate"] === "string" && row["vat_rate"] !== "" ? Number(row["vat_rate"]) : null,
    pricesIncludeVat: row["prices_include_vat"] !== false,
    certificateTitle: str(row["certificate_title"]) ?? "Certificate of completion",
    look: row["look"] === "soft" || row["look"] === "editorial" ? row["look"] : "classroom",
    accent: heldAccent(str(row["accent"])),
    logo: str(row["logo"]),
    announcement: str(row["announcement"]),
  };
}
