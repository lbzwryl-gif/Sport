import { runTx } from '../../core/db';
import type { Topic } from '../../core/events';
import { achievementsRepo, goalsRepo, measurementsRepo, metaRepo, profileRepo, waterRepo } from '../../core/repositories';
import type { Achievement, BodyMeasurement, DailyGoals, Profile, WaterLog } from '../../domain/types';

/** Everything the Home screen shows, read in one consistent snapshot. */
export interface HomeData {
  profile: Profile;
  /** The targets that apply today. */
  goals: DailyGoals | undefined;
  /** Saved weights, oldest first. */
  weights: BodyMeasurement[];
  /** Today's water entries that have not been undone, oldest first. */
  waterLogs: WaterLog[];
  /** Unlocked achievements, newest first. */
  achievements: Achievement[];
  lastBackupAt: string | null;
}

export const HOME_TOPICS: readonly Topic[] = ['profile', 'measurements', 'goals', 'water', 'achievements', 'meta'];

/** Returns null when there is no profile yet (for example right after all data was deleted). */
export function loadHome(day: string): Promise<HomeData | null> {
  return runTx(
    ['profile', 'body_measurements', 'daily_goals', 'water_logs', 'achievements', 'meta'],
    'readonly',
    async (tx) => {
      const profile = await profileRepo.get(tx);
      if (!profile) return null;
      const [goals, weights, waterLogs, achievements, lastBackupAt] = await Promise.all([
        goalsRepo.current(day, tx),
        measurementsRepo.listActive('weight', tx),
        waterRepo.listByDay(day, tx),
        achievementsRepo.list(tx),
        metaRepo.get('lastBackupAt', tx),
      ]);
      return { profile, goals, weights, waterLogs, achievements, lastBackupAt: lastBackupAt ?? null };
    },
  );
}
