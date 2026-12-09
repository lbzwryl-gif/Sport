export function sum(values: readonly number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

/** Share of a target reached, from 0 to 1. A missing or zero target gives 0. */
export function progressRatio(value: number, target: number): number {
  if (!(target > 0) || !(value > 0)) return 0;
  return Math.min(1, value / target);
}
