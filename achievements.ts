import { withTx, type Tx } from '../db';
import type { Achievement, AchievementCode } from '../../domain/types';

const STORE = 'achievements';

export function get(code: AchievementCode, tx?: Tx): Promise<Achievement | undefined> {
  return withTx(tx, [STORE], 'readonly', (t) => t.store(STORE).get<Achievement>(code));
}

/** Unlocked achievements, newest first. */
export function list(tx?: Tx): Promise<Achievement[]> {
  return withTx(tx, [STORE], 'readonly', async (t) =>
    (await t.store(STORE).getAll<Achievement>()).sort((a, b) => b.unlockedAt.localeCompare(a.unlockedAt)),
  );
}

/** Stores an achievement as given. Used when restoring a backup; the app itself calls `unlock`. */
export function put(achievement: Achievement, tx?: Tx): Promise<void> {
  return withTx(tx, [STORE], 'readwrite', (t) => t.store(STORE).put(achievement));
}

/** Unlocks an achievement once. Returns true only when this call unlocked it. */
export function unlock(code: AchievementCode, at: string, tx?: Tx): Promise<boolean> {
  return withTx(tx, [STORE], 'readwrite', async (t) => {
    const store = t.store(STORE);
    if (await store.get<Achievement>(code)) return false;
    await store.put({ code, unlockedAt: at } satisfies Achievement);
    return true;
  });
}

export function remove(code: AchievementCode, tx?: Tx): Promise<void> {
  return withTx(tx, [STORE], 'readwrite', (t) => t.store(STORE).delete(code));
}
