import { describe, expect, it } from "vitest";

import { certificateState, expiryFor, linkedInLink } from "./certificates.ts";
import { qrPath } from "./qr.ts";

describe("certificate expiry", () => {
  it("the same day that many months on, or the month's last day", () => {
    expect(expiryFor("2026-09-28", 24)).toBe("2028-09-28");
    expect(expiryFor("2026-01-31", 1)).toBe("2026-02-28");
    expect(expiryFor("2028-01-31", 1)).toBe("2028-02-29");
    expect(expiryFor("2026-11-15", 2)).toBe("2027-01-15");
    expect(expiryFor("2026-09-28", null)).toBeNull();
    expect(expiryFor("2026-09-28", 0)).toBeNull();
  });
  it("valid through its last day; revoked wins", () => {
    expect(certificateState({ revokedAt: null, expiresOn: "2026-10-13" }, "2026-10-13")).toBe("valid");
    expect(certificateState({ revokedAt: null, expiresOn: "2026-10-12" }, "2026-10-13")).toBe("expired");
    expect(certificateState({ revokedAt: null, expiresOn: null }, "2099-01-01")).toBe("valid");
    expect(certificateState({ revokedAt: "2026-10-01T10:00:00Z", expiresOn: "2026-10-12" }, "2026-10-13")).toBe("revoked");
  });
});

describe("LinkedIn and the QR", () => {
  it("LinkedIn's link carries the expiry when there is one", () => {
    const url = new URL(linkedInLink({ title: "Portuguese for Newcomers (A1)", issuedOn: "2026-09-28", expiresOn: "2028-09-28", code: "CRT-AB12CD34EF" }, "Tessera Languages", (c) => `https://tessera.example/check/${c}`));
    expect(Object.fromEntries(url.searchParams)).toEqual({ startTask: "CERTIFICATION_NAME", name: "Portuguese for Newcomers (A1)", organizationName: "Tessera Languages", issueYear: "2026", issueMonth: "9", expirationYear: "2028", expirationMonth: "9", certUrl: "https://tessera.example/check/CRT-AB12CD34EF", certId: "CRT-AB12CD34EF" });
    expect(new URL(linkedInLink({ title: "X", issuedOn: "2026-09-28", expiresOn: null, code: null }, "S", String)).searchParams.has("expirationYear")).toBe(false);
  });
  it("draws a QR of the check link as one path", async () => {
    const qr = await qrPath("https://tessera.example/check/CRT-AB12CD34EF");
    expect(qr.size).toBeGreaterThanOrEqual(21);
    expect(qr.d).toMatch(/^M\d+ \d+h1v1h-1z/);
    expect(qr.d).not.toContain("<");
  });
});
