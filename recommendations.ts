import { daysBetween, toDayKey } from '../../domain/dates';

/**
 * Simple rules over the person's own data. These are not AI and the screen says so. The result is
 * language-neutral; the screen turns each kind into Hebrew.
 */
export type Recommendation =
  | { kind: 'water_remaining'; remainingMl: number }
  | { kind: 'weigh_in_due'; daysSince: number }
  /** `daysSince` is null when no backup has ever been made. */
  | { kind: 'backup_due'; daysSince: number | null }
  | { kind: 'all_good' };

export interface RecommendationInput {
  now: Date;
  waterTargetMl: number | null;
  waterTodayMl: number;
  /** ISO time of the latest weight, or null when there is none. */
  lastWeightAt: string | null;
  /** ISO time of the latest backup, or null when there never was one. */
  lastBackupAt: string | null;
  /** ISO time the profile was created: backups are only suggested after a few days of use. */
  profileCreatedAt: string;
}

export const WEIGH_IN_AFTER_DAYS = 7;
export const BACKUP_AFTER_DAYS = 30;
export const BACKUP_GRACE_DAYS = 3;
export const MAX_RECOMMENDATIONS = 3;

/** Water is expected to be spread evenly between these hours. */
const DRINKING_DAY_START_HOUR = 7;
const DRINKING_DAY_END_HOUR = 21;
/** How far behind an even pace (as a share of the daily target) before it is worth a nudge. */
const BEHIND_PACE_SHARE = 0.2;

/** Share of the daily water target that would be drunk by now at an even pace, from 0 to 1. */
export function expectedWaterShare(now: Date): number {
  const hour = now.getHours() + now.getMinutes() / 60;
  const share = (hour - DRINKING_DAY_START_HOUR) / (DRINKING_DAY_END_HOUR - DRINKING_DAY_START_HOUR);
  return Math.min(1, Math.max(0, share));
}

function daysSince(iso: string, now: Date): number {
  return Math.max(0, daysBetween(toDayKey(new Date(iso)), toDayKey(now)));
}

/** At most three recommendations, most time-sensitive first. Falls back to "all good". */
export function recommend(input: RecommendationInput): Recommendation[] {
  const found: Recommendation[] = [];
  const target = input.waterTargetMl;

  if (target !== null && target > 0 && input.waterTodayMl < target) {
    const behind = expectedWaterShare(input.now) - input.waterTodayMl / target;
    if (behind >= BEHIND_PACE_SHARE) {
      found.push({ kind: 'water_remaining', remainingMl: target - input.waterTodayMl });
    }
  }

  if (input.lastWeightAt !== null) {
    const days = daysSince(input.lastWeightAt, input.now);
    if (days >= WEIGH_IN_AFTER_DAYS) found.push({ kind: 'weigh_in_due', daysSince: days });
  }

  if (input.lastBackupAt === null) {
    if (daysSince(input.profileCreatedAt, input.now) >= BACKUP_GRACE_DAYS) {
      found.push({ kind: 'backup_due', daysSince: null });
    }
  } else {
    const days = daysSince(input.lastBackupAt, input.now);
    if (days > BACKUP_AFTER_DAYS) found.push({ kind: 'backup_due', daysSince: days });
  }

  return found.length > 0 ? found.slice(0, MAX_RECOMMENDATIONS) : [{ kind: 'all_good' }];
}
