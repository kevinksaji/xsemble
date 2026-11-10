import { differenceInCalendarDays, format, parseISO } from "date-fns";

/** Singapore has no DST, so SGT is a fixed UTC+8. */
const SGT_OFFSET_MS = 8 * 60 * 60 * 1000;

/** yyyy-MM-dd for "today" in Singapore. */
export function sgtToday(now: Date = new Date()): string {
  return new Date(now.getTime() + SGT_OFFSET_MS).toISOString().slice(0, 10);
}

/** 2.1 — a deadline date closes at 23:59 SGT on that day (inclusive of the whole minute). */
export function deadlineAtFromDate(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - SGT_OFFSET_MS);
}

/** 2.1 — "Days from today" stays as an input shortcut. */
export function dateFromDaysFromToday(
  days: number,
  now: Date = new Date(),
): string {
  const today = parseISO(sgtToday(now));
  today.setDate(today.getDate() + days);
  return format(today, "yyyy-MM-dd");
}

export function daysFromToday(date: string, now: Date = new Date()): number {
  return differenceInCalendarDays(parseISO(date), parseISO(sgtToday(now)));
}

export function isPastDeadline(
  deadlineAt: Date,
  now: Date = new Date(),
): boolean {
  return now.getTime() > deadlineAt.getTime();
}

/** "29 October 2026" (SGDS date format). */
export function formatDate(date: string | Date): string {
  return format(
    typeof date === "string" ? parseISO(date) : date,
    "d MMMM yyyy",
  );
}

/** "13 October 2026, 4:05pm" in SGT (SGDS date and time formats), for remarks and audit. */
export function formatDateTime(at: Date): string {
  const sgt = new Date(at.getTime() + SGT_OFFSET_MS);
  const iso = sgt.toISOString();
  const local = new Date(
    Number(iso.slice(0, 4)),
    Number(iso.slice(5, 7)) - 1,
    Number(iso.slice(8, 10)),
    Number(iso.slice(11, 13)),
    Number(iso.slice(14, 16)),
  );
  return format(local, "d MMMM yyyy, h:mmaaa");
}

/** "Due 29 October 2026", or "Closed 29 October 2026" once the deadline has passed. */
export function describeDeadline(
  date: string,
  deadlineAt: Date,
  now: Date = new Date(),
): { label: string; overdue: boolean } {
  const formatted = formatDate(date);
  return isPastDeadline(deadlineAt, now)
    ? { label: `Closed ${formatted}`, overdue: true }
    : { label: `Due ${formatted}`, overdue: false };
}
