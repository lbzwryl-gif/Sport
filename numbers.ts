/** Parses user input such as "80", "80.5" or "80,5". Returns NaN for anything else. */
export function parseDecimal(input: string): number {
  const s = input.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : Number.NaN;
}

export const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

export const roundTo = (n: number, step: number): number => Math.round(n / step) * step;

/** Rounds to one decimal place without floating-point noise (80.1, not 80.10000000000001). */
export const round1 = (n: number): number => Math.round(n * 10) / 10;
