/**
 * Figures, days and money as the staff screens write them, on the school's calendar (its zone), in the language on
 * show. The comps' forms: "Tue 13 Oct" (`fmtDay`), "13 Oct 2026" (`fmtDate`), "€1,609.00" (`fmtMoney`).
 */
const cache = new Map<string, Intl.DateTimeFormat>();
function dtf(locale: string, zone: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${zone}|${JSON.stringify(opts)}`;
  let f = cache.get(key);
  if (f === undefined) {
    f = new Intl.DateTimeFormat(locale, { timeZone: zone, ...opts });
    cache.set(key, f);
  }
  return f;
}

/** A calendar day (`YYYY-MM-DD`) is noon UTC on that day, so no zone moves it across midnight. */
const asInstant = (v: string): Date => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00Z`) : new Date(v));
const zoneFor = (v: string, zone: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? "UTC" : zone);

const parts = (f: Intl.DateTimeFormat, d: Date) => Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));

/** "Tue 13 Oct". */
export function fmtDay(v: string, zone: string, locale = "en-US"): string {
  const p = parts(dtf(locale, zoneFor(v, zone), { weekday: "short", day: "numeric", month: "short" }), asInstant(v));
  return `${p["weekday"]} ${p["day"]} ${p["month"]}`;
}

/** "13 Oct 2026". */
export function fmtDate(v: string, zone: string, locale = "en-US"): string {
  const p = parts(dtf(locale, zoneFor(v, zone), { day: "numeric", month: "short", year: "numeric" }), asInstant(v));
  return `${p["day"]} ${p["month"]} ${p["year"]}`;
}

/** "19:00". */
export function fmtTime(v: string, zone: string, locale = "en-US"): string {
  return dtf(locale, zone, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(v));
}

/** The school's day an instant falls on (`YYYY-MM-DD`). */
export function dayIn(v: string, zone: string): string {
  const p = parts(dtf("en-CA", zone, { year: "numeric", month: "2-digit", day: "2-digit" }), new Date(v));
  return `${p["year"]}-${p["month"]}-${p["day"]}`;
}

/** "€1,609.00", in the school's currency. */
export function fmtMoney(amount: number, currency: string, locale = "en-US"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
