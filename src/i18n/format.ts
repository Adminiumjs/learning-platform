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

/** "5 years", in the language's own plural. */
export function yearsOf(locale: string, n: number): string {
  return new Intl.NumberFormat(tag(locale), { style: "unit", unit: "year", unitDisplay: "long" }).format(n);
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

/** "5–9 Oct" (a week, P2 F); across months "28 Sep–2 Oct". */
export function spanOf(locale: string, from: string, to: string): string {
  const a = atNoon(from);
  const b = atNoon(to);
  if (english(locale)) {
    const end = `${String(b.getUTCDate())} ${MON[b.getUTCMonth()]!}`;
    return a.getUTCMonth() === b.getUTCMonth() ? `${String(a.getUTCDate())}–${end}` : `${String(a.getUTCDate())} ${MON[a.getUTCMonth()]!}–${end}`;
  }
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).formatRange(a, b);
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

/** "Wednesday": a calendar day's weekday, spelled out. */
export function weekdayOf(locale: string, iso: string): string {
  return new Intl.DateTimeFormat(tag(locale), { weekday: "long", timeZone: "UTC" }).format(atNoon(iso));
}

/** "Thu 15 Oct, 19:00": an instant as the school's zone reads it. */
export function dayTimeOf(locale: string, iso: string, zone: string): string {
  return `${dayOf(locale, zonedDay(iso, zone))}, ${timeOf(locale, iso, zone)}`;
}

/** A calendar day moved by whole days (`YYYY-MM-DD`). */
export function addDays(iso: string, days: number): string {
  const d = atNoon(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The Monday of a calendar day's week. */
export function mondayOf(iso: string): string {
  return addDays(iso, -((atNoon(iso).getUTCDay() + 6) % 7));
}

/** The instant a wall-clock time on a day has in a zone ("2026-10-17", "23:59", Lisbon → 22:59Z). */
export function zonedInstant(day: string, time: string, zone: string): string {
  const guess = Date.parse(`${day}T${time}:00Z`);
  // The zone's offset at that moment, read back from how the zone shows the guess.
  let shown: Intl.DateTimeFormatPart[];
  try {
    shown = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(guess));
  } catch {
    return new Date(guess).toISOString();
  }
  const part = (k: string) => shown.find((p) => p.type === k)?.value ?? "00";
  const asUtc = Date.parse(`${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}:00Z`);
  return new Date(guess - (asUtc - guess)).toISOString();
}
