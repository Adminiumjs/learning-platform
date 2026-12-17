/**
 * Certificate extras (plan 92 §4.6: expiry, QR, LinkedIn; E14, S14, S22).
 *
 *   - Expiry is set when a certificate is issued, from its course's months (`courses.certificate_months`; empty =
 *     never), and stored on the certificate: changing a course later never moves one already issued.
 *   - A certificate is revoked (by the school, with a reason the student is sent), expired (past its day), or valid.
 */

/** The choices E14 offers: never, or after 1, 2, 3 or 5 years. */
export const EXPIRY_MONTHS = [null, 12, 24, 36, 60] as const;

/** The day a certificate issued on `issuedOn` stops being valid after `months`: the same day that many months on, or the month's last. */
export function expiryFor(issuedOn: string, months: number | null): string | null {
  if (months === null || !Number.isInteger(months) || months <= 0) return null;
  const [y, m, d] = issuedOn.slice(0, 10).split("-").map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(year)}-${pad(month)}-${pad(Math.min(d, last))}`;
}

export type CertificateState = "valid" | "expired" | "revoked";

/** Its state on a calendar day (`YYYY-MM-DD`): valid through its last day, expired the day after. */
export function certificateState(c: { revokedAt: string | null; expiresOn: string | null }, today: string): CertificateState {
  if (c.revokedAt !== null) return "revoked";
  if (c.expiresOn !== null && c.expiresOn.slice(0, 10) < today.slice(0, 10)) return "expired";
  return "valid";
}

/** LinkedIn's add-a-certification link: the name, the school, the month issued, the month it expires, the check link and code. */
export function linkedInLink(c: { title: string; issuedOn: string; expiresOn: string | null; code: string | null }, school: string, checkLink: (code: string) => string): string {
  const [year, month] = c.issuedOn.split("-");
  const q = new URLSearchParams({ startTask: "CERTIFICATION_NAME", name: c.title, organizationName: school, issueYear: year ?? "", issueMonth: String(Number(month ?? "1")) });
  if (c.expiresOn !== null) {
    const [ey, em] = c.expiresOn.split("-");
    q.set("expirationYear", ey ?? "");
    q.set("expirationMonth", String(Number(em ?? "1")));
  }
  if (c.code !== null) {
    q.set("certUrl", checkLink(c.code));
    q.set("certId", c.code);
  }
  return `https://www.linkedin.com/profile/add?${q.toString()}`;
}
