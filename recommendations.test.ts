import { describe, expect, it } from 'vitest';
import {
  BACKUP_AFTER_DAYS,
  BACKUP_GRACE_DAYS,
  expectedWaterShare,
  MAX_RECOMMENDATIONS,
  recommend,
  WEIGH_IN_AFTER_DAYS,
  type RecommendationInput,
} from '../src/features/home/recommendations';

const at = (day: number, hour = 12, minute = 0, month = 11): Date => new Date(2026, month, day, hour, minute);

/** A person who is fully up to date at noon on 9 December: nothing to suggest. */
function input(overrides: Partial<RecommendationInput> = {}): RecommendationInput {
  return {
    now: at(9, 12),
    waterTargetMl: 2800,
    waterTodayMl: 1500, // 12:00 is 36% of the drinking day; 1500 / 2800 = 54%
    lastWeightAt: at(8, 8).toISOString(),
    lastBackupAt: at(1, 10).toISOString(),
    profileCreatedAt: at(1, 9).toISOString(),
    ...overrides,
  };
}

describe('expectedWaterShare', () => {
  it('spreads the day evenly between 07:00 and 21:00', () => {
    expect(expectedWaterShare(at(9, 7, 0))).toBe(0);
    expect(expectedWaterShare(at(9, 14, 0))).toBe(0.5);
    expect(expectedWaterShare(at(9, 21, 0))).toBe(1);
    expect(expectedWaterShare(at(9, 10, 30))).toBeCloseTo(0.25, 10);
  });

  it('stays between 0 and 1 outside those hours', () => {
    expect(expectedWaterShare(at(9, 3, 0))).toBe(0);
    expect(expectedWaterShare(at(9, 23, 30))).toBe(1);
  });
});

describe('recommend: water', () => {
  it('stays quiet when the person is on pace or ahead', () => {
    expect(recommend(input())).toEqual([{ kind: 'all_good' }]);
  });

  it('nudges when the person is at least a fifth of the target behind an even pace', () => {
    // 14:00 -> 50% expected. 500 / 2800 = 17.9% drunk -> 32% behind
    const result = recommend(input({ now: at(9, 14), waterTodayMl: 500 }));
    expect(result).toEqual([{ kind: 'water_remaining', remainingMl: 2300 }]);
  });

  it('does not nudge when only a little behind', () => {
    // 14:00 -> 50% expected. 1500 / 2800 = 53.6% -> ahead
    expect(recommend(input({ now: at(9, 14), waterTodayMl: 1500 }))).toEqual([{ kind: 'all_good' }]);
    // 14:00 -> 50% expected. 1000 / 2800 = 35.7% -> 14% behind: below the threshold
    expect(recommend(input({ now: at(9, 14), waterTodayMl: 1000 }))).toEqual([{ kind: 'all_good' }]);
  });

  it('does not nag in the early morning, when the expected share is still 0', () => {
    expect(recommend(input({ now: at(9, 6, 30), waterTodayMl: 0 }))).toEqual([{ kind: 'all_good' }]);
    expect(recommend(input({ now: at(9, 7, 0), waterTodayMl: 0 }))).toEqual([{ kind: 'all_good' }]);
  });

  it('nudges late in the evening when far from the target', () => {
    const result = recommend(input({ now: at(9, 22), waterTodayMl: 1800 }));
    expect(result[0]).toEqual({ kind: 'water_remaining', remainingMl: 1000 });
  });

  it('stays quiet once the target is reached, and when there is no target', () => {
    expect(recommend(input({ now: at(9, 20), waterTodayMl: 2800 }))).toEqual([{ kind: 'all_good' }]);
    expect(recommend(input({ now: at(9, 20), waterTodayMl: 3500 }))).toEqual([{ kind: 'all_good' }]);
    expect(recommend(input({ now: at(9, 20), waterTodayMl: 0, waterTargetMl: null }))).toEqual([{ kind: 'all_good' }]);
    expect(recommend(input({ now: at(9, 20), waterTodayMl: 0, waterTargetMl: 0 }))).toEqual([{ kind: 'all_good' }]);
  });
});

describe('recommend: weigh-in', () => {
  it(`asks for a weigh-in after ${WEIGH_IN_AFTER_DAYS} days`, () => {
    expect(recommend(input({ lastWeightAt: at(2, 8).toISOString() }))).toEqual([{ kind: 'weigh_in_due', daysSince: 7 }]);
    expect(recommend(input({ lastWeightAt: at(1, 8).toISOString() }))).toEqual([{ kind: 'weigh_in_due', daysSince: 8 }]);
  });

  it('does not ask before that', () => {
    expect(recommend(input({ lastWeightAt: at(3, 8).toISOString() }))).toEqual([{ kind: 'all_good' }]);
  });

  it('counts calendar days, not hours', () => {
    // 23:59 on the 2nd and 00:01 on the 9th are only 6 days and 2 minutes apart, but 7 calendar days
    const result = recommend(input({ now: at(9, 0, 1), lastWeightAt: at(2, 23, 59).toISOString() }));
    expect(result).toEqual([{ kind: 'weigh_in_due', daysSince: 7 }]);
  });

  it('is skipped when no weight exists', () => {
    expect(recommend(input({ lastWeightAt: null }))).toEqual([{ kind: 'all_good' }]);
  });

  it('treats a weight dated in the future (clock moved back) as zero days ago', () => {
    expect(recommend(input({ lastWeightAt: at(12, 8).toISOString() }))).toEqual([{ kind: 'all_good' }]);
  });
});

describe('recommend: backup', () => {
  it(`waits ${BACKUP_GRACE_DAYS} days of use before the first backup reminder`, () => {
    const never = { lastBackupAt: null };
    expect(recommend(input({ ...never, profileCreatedAt: at(8, 9).toISOString() }))).toEqual([{ kind: 'all_good' }]);
    expect(recommend(input({ ...never, profileCreatedAt: at(7, 9).toISOString() }))).toEqual([{ kind: 'all_good' }]);
    expect(recommend(input({ ...never, profileCreatedAt: at(6, 9).toISOString() }))).toEqual([
      { kind: 'backup_due', daysSince: null },
    ]);
  });

  it(`reminds again when the last backup is older than ${BACKUP_AFTER_DAYS} days`, () => {
    const now = at(9, 12);
    const daysAgo = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 10).toISOString();
    expect(recommend(input({ lastBackupAt: daysAgo(30), profileCreatedAt: daysAgo(60) }))).toEqual([{ kind: 'all_good' }]);
    expect(recommend(input({ lastBackupAt: daysAgo(31), profileCreatedAt: daysAgo(60) }))).toEqual([
      { kind: 'backup_due', daysSince: 31 },
    ]);
  });
});

describe('recommend: combining', () => {
  it('lists the most time-sensitive first: water, weigh-in, backup', () => {
    const result = recommend(
      input({
        now: at(9, 18),
        waterTodayMl: 200,
        lastWeightAt: at(1, 8).toISOString(),
        lastBackupAt: null,
        profileCreatedAt: at(1, 9).toISOString(),
      }),
    );
    expect(result.map((r) => r.kind)).toEqual(['water_remaining', 'weigh_in_due', 'backup_due']);
    expect(result.length).toBeLessThanOrEqual(MAX_RECOMMENDATIONS);
  });

  it('never returns more than the maximum, and never an empty list', () => {
    expect(MAX_RECOMMENDATIONS).toBe(3);
    expect(recommend(input()).length).toBe(1);
  });
});
