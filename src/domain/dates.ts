/** Dates are stored as ISO calendar dates (`2026-12-21`), as the extraction API returns them. */

function isoFromParts(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1) return null;
  // Day 0 of the next month is the last day of this one, leap years included.
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > lastDay) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** True for a real calendar date in ISO form. */
export function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match !== null && isoFromParts(Number(match[1]), Number(match[2]), Number(match[3])) === value;
}

/** Whether the locale writes the month before the day (`12/21/2026` in American English). */
export function monthFirst(locale: string): boolean {
  // Not formatToParts: Hermes on iOS does not implement it. In 21 December 2026 the day and
  // the month are told apart by their digits.
  const text = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.UTC(2026, 11, 21)));
  const month = text.indexOf('12');
  const day = text.indexOf('21');
  return month >= 0 && day >= 0 && month < day;
}

/**
 * Reads a date typed by the user: ISO (`2026-12-21`), or day, month and year separated by
 * `/`, `.` or `-` in the order of the locale (`21/12/2026` in French, `12/21/2026` in
 * American English), or the same eight digits run together (`21122026`). A two-digit year is
 * in the 2000s. Returns the ISO date or null.
 */
export function parseDate(input: string, locale: string): string | null {
  const text = input.trim();
  if (isIsoDate(text)) return text;
  const match =
    /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(text) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(text);
  if (!match) return null;
  const first = Number(match[1]);
  const second = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) year += 2000;
  return monthFirst(locale) ? isoFromParts(year, first, second) : isoFromParts(year, second, first);
}

/** Formats an ISO date for display: `21 déc. 2026`, `Dec 21, 2026`. */
export function formatDate(iso: string, locale: string): string {
  if (!isIsoDate(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

/**
 * Shapes what is typed in the date field as it is typed: digits only, at most eight, with the
 * slashes put in (`2112` becomes `21/12`). A slash appears only once a digit follows it, so
 * deleting never gets stuck on one.
 */
export function maskDate(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** Formats an ISO date for an input field, in the numeric order of the locale. */
export function dateForInput(iso: string, locale: string): string {
  if (!isIsoDate(iso)) return '';
  const [y, m, d] = iso.split('-') as [string, string, string];
  return monthFirst(locale) ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}

/** Today in the device's time zone, as an ISO date. */
export function todayIso(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
