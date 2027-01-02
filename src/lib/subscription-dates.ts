/**
 * Calendar-date helpers for annual subscription periods.
 *
 * All arithmetic uses ISO YYYY-MM-DD strings and UTC-midnight Date values so no
 * local timezone offset or DST transition can shift a subscription day.
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatUtcIsoDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

/** Strictly validates a YYYY-MM-DD calendar date (rejects e.g. 2027-02-30). */
export function isValidIsoDate(value: string | null | undefined): boolean {
  if (!value) return false;
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Annual term: Start Date + 1 calendar year - 1 day.
 * Example: 2027-01-02 -> 2028-01-01.
 * Leap years: 2027-03-01 -> 2028-02-29; 2028-02-29 -> 2029-02-28.
 */
export function addAnnualSubscriptionEndDate(startIso: string | null | undefined): string | null {
  if (!isValidIsoDate(startIso)) return null;
  const match = ISO_DATE.exec(startIso!)!;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year >= 9999) return null;
  const next = new Date(Date.UTC(year + 1, month - 1, day));
  next.setUTCDate(next.getUTCDate() - 1);
  return formatUtcIsoDate(next);
}

/** ISO YYYY-MM-DD dates compare lexicographically in calendar order. */
export function isSubscriptionEndBeforeStart(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
): boolean {
  return Boolean(startIso && endIso && isValidIsoDate(startIso) && isValidIsoDate(endIso) && endIso < startIso);
}
