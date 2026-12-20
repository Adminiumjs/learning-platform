/**
 * D49's cookie: set only once the visitor allows it on `/r/<code>`, after the click is kept on the server, and holding
 * nothing but the link's affiliate (its row's key). At checkout the buyer's own click for it is named; nothing else
 * reads it.
 */
const NAME = "lp_ref";
const DAYS = 30;

export function setReferralCookie(affiliateId: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${NAME}=${encodeURIComponent(affiliateId)}; Max-Age=${String(DAYS * 86_400)}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
}

export function referralCookie(): string | null {
  if (typeof document === "undefined") return null;
  const found = document.cookie.split("; ").find((c) => c.startsWith(`${NAME}=`));
  return found === undefined ? null : decodeURIComponent(found.slice(NAME.length + 1));
}
