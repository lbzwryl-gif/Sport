export const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Local calendar day as YYYY-MM-DD. */
export function toDayKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function isValidDayKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/** Local midnight of the given day key. */
export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

export function addDays(key: string, delta: number): string {
  const date = parseDayKey(key);
  date.setDate(date.getDate() + delta);
  return toDayKey(date);
}

/** The seven day keys of the Sunday-first week that contains `key`. */
export function weekDays(key: string): string[] {
  const start = addDays(key, -parseDayKey(key).getDay());
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Whole local days from one day key to another (positive when `to` is later). */
export function daysBetween(fromDay: string, toDay: string): number {
  return Math.round((parseDayKey(toDay).getTime() - parseDayKey(fromDay).getTime()) / 86_400_000);
}

export function ageFromBirthDate(birthDate: string, now: Date = new Date()): number {
  const b = parseDayKey(birthDate);
  let age = now.getFullYear() - b.getFullYear();
  const hadBirthday =
    now.getMonth() > b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() >= b.getDate());
  if (!hadBirthday) age -= 1;
  return age;
}
