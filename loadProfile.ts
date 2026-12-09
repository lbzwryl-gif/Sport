import { runTx } from '../../core/db';
import type { Topic } from '../../core/events';
import { goalsRepo, measurementsRepo, metaRepo, profileRepo } from '../../core/repositories';
import { targetsForProfile, type TargetsResult } from '../../domain/targets';
import type { BodyMeasurement, DailyGoals, Profile } from '../../domain/types';

export interface ProfileScreenData {
  profile: Profile;
  weight: BodyMeasurement | undefined;
  /** The targets that apply today. */
  goals: DailyGoals | undefined;
  lastBackupAt: string | null;
  /** What the formulas suggest for the current details and weight; null without a weight. */
  suggested: TargetsResult | null;
}

export const PROFILE_TOPICS: readonly Topic[] = ['profile', 'measurements', 'goals', 'meta'];

/** Returns null when there is no profile (for example right after all data was deleted). */
export function loadProfileScreen(day: string): Promise<ProfileScreenData | null> {
  return runTx(['profile', 'body_measurements', 'daily_goals', 'meta'], 'readonly', async (tx) => {
    const profile = await profileRepo.get(tx);
    if (!profile) return null;
    const [weight, goals, lastBackupAt] = await Promise.all([
      measurementsRepo.latest('weight', tx),
      goalsRepo.current(day, tx),
      metaRepo.get('lastBackupAt', tx),
    ]);
    return {
      profile,
      weight,
      goals,
      lastBackupAt: lastBackupAt ?? null,
      suggested: weight ? targetsForProfile(profile, weight.value) : null,
    };
  });
}
