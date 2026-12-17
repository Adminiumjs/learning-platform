/**
 * Figures and dates in the page's language: money in the school's currency,
 * a day as the comps write it ("Mon 4 Jan"). English reads the British order
 * the comps use (`designs/plan-92/school-data.js`, `fmtDay`, `fmtMoney`).
 * Dates are calendar days (`YYYY-MM-DD`), drawn in UTC so no zone moves them.
 */
const tag = (locale: string): string => (locale.toLowerCase().startsWith("en") ? "en-GB" : locale);

export function money(locale: string, currency: string, amount: number): string {
  try {
    return new Intl.NumberFormat(tag(locale), { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

const atNoon = (iso: string): Date => new Date(`${iso.slice(0, 10)}T12:00:00Z`);

// English spells the comps' three-letter names ("Sep", never ICU's "Sept"), the same on every engine.
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const english = (locale: string) => locale.toLowerCase().startsWith("en");

/** "Mon 4 Jan". */
export function dayOf(locale: string, iso: string): string {
  const d = atNoon(iso);
  if (english(locale)) return `${DOW[d.getUTCDay()]!} ${String(d.getUTCDate())} ${MON[d.getUTCMonth()]!}`;
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

/** "4 Jan 2027". */
export function dateOf(locale: string, iso: string): string {
  const d = atNoon(iso);
  if (english(locale)) return `${String(d.getUTCDate())} ${MON[d.getUTCMonth()]!} ${String(d.getUTCFullYear())}`;
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

/** "18:42" in the school's zone (a purchase's moment, S5). */
export function timeOf(locale: string, iso: string, zone: string): string {
  try {
    return new Intl.DateTimeFormat(english(locale) ? "en-GB" : locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

/** The calendar day of an instant in the school's zone, `YYYY-MM-DD`. */
export function zonedDay(iso: string, zone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: zone }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}
