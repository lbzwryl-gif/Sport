import type { FieldError } from '../domain/validation';
import { he } from './he';

/** The real minus sign (U+2212), not a hyphen. Wrap signed numbers in <Num> so it stays in place. */
export const MINUS = '−';

const numberFormats = new Map<number, Intl.NumberFormat>();

function numberFormat(maxFractionDigits: number): Intl.NumberFormat {
  let format = numberFormats.get(maxFractionDigits);
  if (!format) {
    format = new Intl.NumberFormat('he-IL', { maximumFractionDigits: maxFractionDigits });
    numberFormats.set(maxFractionDigits, format);
  }
  return format;
}

/** 2,350 or 80.5 (never a signed number: see formatSigned). */
export function formatNumber(n: number, maxFractionDigits = 0): string {
  return numberFormat(maxFractionDigits).format(Math.abs(n));
}

/** +0.6 or −1.2; plain 0 when the change rounds to nothing. */
export function formatSigned(n: number, maxFractionDigits = 1): string {
  const abs = formatNumber(n, maxFractionDigits);
  if (abs === '0') return '0';
  return `${n < 0 ? MINUS : '+'}${abs}`;
}

export const formatKg = (n: number): string => `${formatNumber(n, 1)} ${he.units.kg}`;
export const formatKcal = (n: number): string => `${formatNumber(n)} ${he.units.kcal}`;
export const formatMl = (n: number): string => `${formatNumber(n)} ${he.units.ml}`;
export const formatGrams = (n: number): string => `${formatNumber(n)} ${he.units.g}`;

const longDate = new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short' });
const fullDate = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short', year: 'numeric' });

/** יום רביעי, 9 בדצמבר */
export const formatLongDate = (date: Date): string => longDate.format(date);
/** 9 בדצמ׳ */
export const formatShortDate = (date: Date): string => shortDate.format(date);
/** 9 בדצמ׳ 2026 */
export const formatFullDate = (date: Date): string => fullDate.format(date);

/** היום, אתמול, לפני 3 ימים, לפני שבועיים... */
export function relativeDays(days: number): string {
  if (days <= 0) return he.time.today;
  if (days === 1) return he.time.yesterday;
  if (days === 2) return he.time.dayBefore;
  if (days < 7) return he.time.daysAgo(days);
  const weeks = Math.floor(days / 7);
  if (weeks === 1) return he.time.weekAgo;
  return he.time.weeksAgo(weeks);
}

export function greetingFor(hour: number): string {
  const g = he.home.greeting;
  if (hour >= 5 && hour < 12) return g.morning;
  if (hour >= 12 && hour < 17) return g.noon;
  if (hour >= 17 && hour < 21) return g.evening;
  return g.night;
}

/** Turns a language-neutral validation result into Hebrew. */
export function fieldErrorText(error: FieldError): string {
  const v = he.validation;
  const n = (value: number | undefined): string => formatNumber(value ?? 0, 1);
  switch (error.code) {
    case 'required':
      return v.required;
    case 'invalid':
      return v.invalid;
    case 'range':
      return v.range(n(error.min), n(error.max));
    case 'too_young':
      return v.tooYoung(n(error.min));
    case 'too_old':
      return v.tooOld(n(error.max));
    case 'too_long':
      return v.tooLong(n(error.max));
  }
}
