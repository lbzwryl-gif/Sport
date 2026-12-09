import { withTx, type Tx } from '../db';
import type { WaterLog } from '../../domain/types';

const STORE = 'water_logs';

export function put(log: WaterLog, tx?: Tx): Promise<void> {
  return withTx(tx, [STORE], 'readwrite', (t) => t.store(STORE).put(log));
}

export function get(id: string, tx?: Tx): Promise<WaterLog | undefined> {
  return withTx(tx, [STORE], 'readonly', (t) => t.store(STORE).get<WaterLog>(id));
}

/** Every stored entry, including undone ones. Used by the backup. */
export function listAll(tx?: Tx): Promise<WaterLog[]> {
  return withTx(tx, [STORE], 'readonly', async (t) =>
    (await t.store(STORE).getAll<WaterLog>()).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)),
  );
}

/** Entries of one local day that have not been undone, oldest first. */
export function listByDay(day: string, tx?: Tx): Promise<WaterLog[]> {
  return withTx(tx, [STORE], 'readonly', async (t) => {
    const logs = await t.store(STORE).getAllByIndex<WaterLog>('by_day', day);
    return logs.filter((l) => l.deletedAt === null).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
  });
}
