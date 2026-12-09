import { withTx, type Tx } from '../db';
import type { DailyGoals } from '../../domain/types';

const STORE = 'daily_goals';

export function put(goals: DailyGoals, tx?: Tx): Promise<void> {
  return withTx(tx, [STORE], 'readwrite', (t) => t.store(STORE).put(goals));
}

/** All target records, oldest first. */
export function list(tx?: Tx): Promise<DailyGoals[]> {
  return withTx(tx, [STORE], 'readonly', async (t) => {
    const all = await t.store(STORE).getAll<DailyGoals>();
    return all.sort((a, b) =>
      a.effectiveFrom === b.effectiveFrom
        ? a.createdAt.localeCompare(b.createdAt)
        : a.effectiveFrom.localeCompare(b.effectiveFrom),
    );
  });
}

/**
 * The targets that apply on `day`: the newest record that starts on or before it. When the
 * device clock is earlier than every record, the newest record is returned instead.
 */
export async function current(day: string, tx?: Tx): Promise<DailyGoals | undefined> {
  const all = await list(tx);
  let found: DailyGoals | undefined;
  for (const goals of all) {
    if (goals.effectiveFrom <= day) found = goals;
  }
  return found ?? all[all.length - 1];
}

/** The record that starts exactly on `day`, if any. */
export async function startingOn(day: string, tx?: Tx): Promise<DailyGoals | undefined> {
  const all = await list(tx);
  let found: DailyGoals | undefined;
  for (const goals of all) {
    if (goals.effectiveFrom === day) found = goals;
  }
  return found;
}
