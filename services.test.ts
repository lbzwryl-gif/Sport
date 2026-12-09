import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBackup, backupFileName, readBackupFile } from '../src/core/backup';
import { deleteDatabase, runTx, STORE_NAMES, DB_VERSION } from '../src/core/db';
import {
  completeOnboarding,
  deleteAllData,
  logWater,
  logWeight,
  recordBackup,
  restoreBackup,
  saveTargets,
  undoWater,
  updateProfile,
} from '../src/core/services';
import { achievementsRepo, goalsRepo, measurementsRepo, metaRepo, profileRepo, waterRepo } from '../src/core/repositories';
import { loadHome } from '../src/features/home/loadHome';
import { MAX_BACKUP_BYTES, parseBackup, type BackupFile } from '../src/domain/backup';
import { toDayKey } from '../src/domain/dates';
import type { Achievement } from '../src/domain/types';
import { NOW, minutesAfter, on, onboardingInput, watchTopics } from './helpers';

const stoppers: Array<() => void> = [];
function watch(...topics: Parameters<typeof watchTopics>) {
  const watcher = watchTopics(...topics);
  stoppers.push(watcher.stop);
  return watcher;
}

beforeEach(async () => {
  await deleteDatabase();
});

afterEach(() => {
  while (stoppers.length > 0) stoppers.pop()?.();
});

const TODAY = toDayKey(NOW);

describe('completeOnboarding', () => {
  it('saves the profile, the first weight, the first targets and the first achievement together', async () => {
    await completeOnboarding(onboardingInput(), NOW);

    const profile = await profileRepo.get();
    expect(profile).toMatchObject({
      id: 'me',
      displayName: 'דני',
      sex: 'male',
      birthDate: '1996-06-15',
      heightCm: 180,
      goal: 'lose_fat',
      activityLevel: 'moderate',
      trainingDaysPerWeek: 4,
      onboardingCompletedAt: NOW.toISOString(),
    });

    const weights = await measurementsRepo.listActive('weight');
    expect(weights).toHaveLength(1);
    expect(weights[0]).toMatchObject({ value: 80, unit: 'kg', source: 'onboarding', deletedAt: null });

    const goals = await goalsRepo.current(TODAY);
    expect(goals).toMatchObject({
      calories: 2350,
      proteinG: 160,
      carbsG: 280,
      fatG: 65,
      waterMl: 2800,
      effectiveFrom: TODAY,
      source: 'auto',
    });

    expect((await achievementsRepo.list()).map((a) => a.code)).toEqual(['profile_completed']);
  });

  it('marks the targets "manual" when the person changed them', async () => {
    await completeOnboarding(
      onboardingInput({ targets: { calories: 2200, proteinG: 160, carbsG: 250, fatG: 65, waterMl: 2800 } }),
      NOW,
    );
    expect((await goalsRepo.current(TODAY))?.source).toBe('manual');
  });

  it('rounds weight and height to one decimal place', async () => {
    await completeOnboarding(onboardingInput({ weightKg: 80.46, heightCm: 180.44 }), NOW);
    expect((await measurementsRepo.latest('weight'))?.value).toBe(80.5);
    expect((await profileRepo.get())?.heightCm).toBe(180.4);
  });

  it('gives every record its own id', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    const weight = await measurementsRepo.latest('weight');
    const goals = await goalsRepo.current(TODAY);
    expect(weight?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(goals?.id).toMatch(/^[0-9a-f]{8}-/);
    expect(weight?.id).not.toBe(goals?.id);
  });

  it('announces what changed', async () => {
    const seen = watch('profile', 'measurements', 'goals', 'achievements', 'water', 'meta');
    await completeOnboarding(onboardingInput(), NOW);
    expect(seen.count('profile')).toBe(1);
    expect(seen.count('measurements')).toBe(1);
    expect(seen.count('goals')).toBe(1);
    expect(seen.count('achievements')).toBe(1);
    expect(seen.count('water')).toBe(0);
    expect(seen.count('meta')).toBe(0);
  });
});

describe('updateProfile', () => {
  it('fails when there is no profile, and creates nothing', async () => {
    const details = onboardingInput();
    await expect(updateProfile(details, NOW)).rejects.toThrow('Profile does not exist');
    expect(await profileRepo.get()).toBeUndefined();
  });

  it('changes the personal details and keeps the history of the profile', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    const later = minutesAfter(60 * 24);
    await updateProfile(
      { ...onboardingInput(), displayName: 'דנה', sex: 'female', heightCm: 168.26, goal: 'maintain', trainingDays: 2 },
      later,
    );
    const profile = await profileRepo.get();
    expect(profile).toMatchObject({
      displayName: 'דנה',
      sex: 'female',
      heightCm: 168.3,
      goal: 'maintain',
      trainingDaysPerWeek: 2,
      createdAt: NOW.toISOString(),
      onboardingCompletedAt: NOW.toISOString(),
      updatedAt: later.toISOString(),
    });
  });

  it('does not touch the stored targets or weights', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await updateProfile({ ...onboardingInput(), goal: 'gain_muscle' }, minutesAfter(5));
    expect((await goalsRepo.list()).length).toBe(1);
    expect((await goalsRepo.current(TODAY))?.calories).toBe(2350);
    expect((await measurementsRepo.listActive('weight')).length).toBe(1);
  });
});

describe('saveTargets', () => {
  const edited = { calories: 2500, proteinG: 170, carbsG: 300, fatG: 70, waterMl: 3000 };

  it('replaces the record of the same day instead of adding another', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    const first = await goalsRepo.current(TODAY);
    await saveTargets(edited, minutesAfter(30));

    const all = await goalsRepo.list();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ ...edited, id: first?.id, createdAt: first?.createdAt, source: 'manual' });
    expect(all[0]?.updatedAt).toBe(minutesAfter(30).toISOString());
  });

  it('starts a new record on a new day and keeps the old one', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    const tomorrow = on(2026, 12, 10);
    await saveTargets(edited, tomorrow);

    const all = await goalsRepo.list();
    expect(all.map((g) => g.effectiveFrom)).toEqual(['2026-12-09', '2026-12-10']);
    expect((await goalsRepo.current('2026-12-09'))?.calories).toBe(2350);
    expect((await goalsRepo.current('2026-12-10'))?.calories).toBe(2500);
    expect((await goalsRepo.current('2026-12-25'))?.calories).toBe(2500);
  });

  it('falls back to the newest record when the device clock is behind every record', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    expect((await goalsRepo.current('2020-01-01'))?.calories).toBe(2350);
  });

  it('is "auto" only when it equals what the formulas suggest for the profile and latest weight', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await saveTargets({ calories: 2350, proteinG: 160, carbsG: 280, fatG: 65, waterMl: 2800 }, minutesAfter(1));
    expect((await goalsRepo.current(TODAY))?.source).toBe('auto');

    await saveTargets(edited, minutesAfter(2));
    expect((await goalsRepo.current(TODAY))?.source).toBe('manual');
  });

  it('announces only the goals topic', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    const seen = watch('goals', 'profile', 'measurements');
    await saveTargets(edited, minutesAfter(1));
    expect(seen.count('goals')).toBe(1);
    expect(seen.count('profile')).toBe(0);
    expect(seen.count('measurements')).toBe(0);
  });
});

describe('logWeight', () => {
  it('stores a rounded manual measurement', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    const saved = await logWeight(79.44, minutesAfter(60 * 24));
    expect(saved).toMatchObject({ type: 'weight', value: 79.4, unit: 'kg', source: 'manual', deletedAt: null });
    expect((await measurementsRepo.latest('weight'))?.id).toBe(saved.id);
  });

  it('keeps weights in time order and returns the newest as latest', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await logWeight(79.9, minutesAfter(60 * 48));
    await logWeight(80.3, minutesAfter(60 * 24));
    const values = (await measurementsRepo.listActive('weight')).map((m) => m.value);
    expect(values).toEqual([80, 80.3, 79.9]);
    expect((await measurementsRepo.latest('weight'))?.value).toBe(79.9);
  });

  it('rejects values outside 30-300 kg and stores nothing', async () => {
    for (const bad of [29.9, 300.1, 0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(logWeight(bad, NOW)).rejects.toThrow(RangeError);
    }
    expect(await measurementsRepo.listAll()).toHaveLength(0);
  });

  it('accepts the limits', async () => {
    await logWeight(30, NOW);
    await logWeight(300, minutesAfter(1));
    expect((await measurementsRepo.listActive('weight')).map((m) => m.value)).toEqual([30, 300]);
  });

  it('announces measurements', async () => {
    const seen = watch('measurements');
    await logWeight(80, NOW);
    expect(seen.count('measurements')).toBe(1);
  });
});

describe('logWater', () => {
  beforeEach(async () => {
    await completeOnboarding(onboardingInput(), NOW); // water target: 2800 ml
  });

  it('only accepts whole numbers of ml from 50 to 2000', async () => {
    for (const bad of [49, 2001, 250.5, 0, -250, Number.NaN]) {
      await expect(logWater(bad, NOW)).rejects.toThrow(RangeError);
    }
    expect(await waterRepo.listAll()).toHaveLength(0);
    await logWater(50, NOW);
    await logWater(2000, minutesAfter(1));
    expect((await waterRepo.listByDay(TODAY)).map((l) => l.amountMl)).toEqual([50, 2000]);
  });

  it('files entries under the local day of the entry', async () => {
    await logWater(250, on(2026, 12, 9, 23, 55));
    await logWater(250, on(2026, 12, 10, 0, 5));
    expect((await waterRepo.listByDay('2026-12-09')).length).toBe(1);
    expect((await waterRepo.listByDay('2026-12-10')).length).toBe(1);
  });

  it('unlocks "daily water goal" exactly when the day reaches the target', async () => {
    await logWater(2000, minutesAfter(0));
    expect(await achievementsRepo.get('water_goal_reached')).toBeUndefined();
    await logWater(799, minutesAfter(1)); // 2799 of 2800
    expect(await achievementsRepo.get('water_goal_reached')).toBeUndefined();
    await logWater(50, minutesAfter(2)); // 2849
    expect(await achievementsRepo.get('water_goal_reached')).toBeDefined();
  });

  it('counts only the entries of the same day', async () => {
    await logWater(2000, on(2026, 12, 8, 20, 0));
    await logWater(1000, on(2026, 12, 9, 8, 0));
    expect(await achievementsRepo.get('water_goal_reached')).toBeUndefined();
  });

  it('unlocks once, at the entry that reached the target', async () => {
    const first = await logWater(2000, minutesAfter(0));
    const second = await logWater(800, minutesAfter(5));
    const third = await logWater(250, minutesAfter(10));
    const achievement = await achievementsRepo.get('water_goal_reached');
    expect(achievement?.unlockedAt).toBe(second.loggedAt);
    expect(achievement?.unlockedAt).not.toBe(first.loggedAt);
    expect(achievement?.unlockedAt).not.toBe(third.loggedAt);
  });

  it('announces achievements only when one is newly unlocked', async () => {
    const seen = watch('water', 'achievements');
    await logWater(2000, minutesAfter(0));
    await logWater(800, minutesAfter(5));
    await logWater(250, minutesAfter(10));
    expect(seen.count('water')).toBe(3);
    expect(seen.count('achievements')).toBe(1);
  });

  it('does not unlock anything when there are no targets yet', async () => {
    await deleteAllData();
    await logWater(2000, NOW);
    await logWater(2000, minutesAfter(1));
    await logWater(2000, minutesAfter(2));
    expect(await achievementsRepo.list()).toHaveLength(0);
  });
});

describe('undoWater', () => {
  beforeEach(async () => {
    await completeOnboarding(onboardingInput(), NOW);
  });

  it('hides the entry but keeps it in storage, marked as undone', async () => {
    const log = await logWater(250, NOW);
    await undoWater(log.id, minutesAfter(1));
    expect(await waterRepo.listByDay(TODAY)).toHaveLength(0);
    const all = await waterRepo.listAll();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: log.id, deletedAt: minutesAfter(1).toISOString() });
  });

  it('does nothing for an unknown or already undone entry', async () => {
    const log = await logWater(250, NOW);
    await undoWater(log.id, minutesAfter(1));
    await undoWater(log.id, minutesAfter(2));
    await undoWater('does-not-exist', minutesAfter(3));
    const all = await waterRepo.listAll();
    expect(all).toHaveLength(1);
    expect(all[0]?.deletedAt).toBe(minutesAfter(1).toISOString());
  });

  it('takes the achievement back when the entry that earned it is undone and the goal is no longer met', async () => {
    await logWater(2000, minutesAfter(0));
    const earned = await logWater(800, minutesAfter(5));
    expect(await achievementsRepo.get('water_goal_reached')).toBeDefined();

    const seen = watch('achievements');
    await undoWater(earned.id, minutesAfter(6));
    expect(await achievementsRepo.get('water_goal_reached')).toBeUndefined();
    expect(seen.count('achievements')).toBe(1);
  });

  it('keeps the achievement when the goal is still met without the undone entry', async () => {
    await logWater(2000, minutesAfter(0));
    const earned = await logWater(2000, minutesAfter(5)); // total 4000, unlocked here
    await logWater(1000, minutesAfter(10)); // total 5000
    await undoWater(earned.id, minutesAfter(11)); // 3000 left: still above 2800
    expect(await achievementsRepo.get('water_goal_reached')).toBeDefined();
  });

  it('keeps the achievement when an entry that did not earn it is undone', async () => {
    await logWater(2000, minutesAfter(0));
    await logWater(800, minutesAfter(5)); // earned here
    const extra = await logWater(250, minutesAfter(10));
    await undoWater(extra.id, minutesAfter(11));
    expect(await achievementsRepo.get('water_goal_reached')).toBeDefined();
  });

  it('lets the person earn it again after it was taken back', async () => {
    await logWater(2000, minutesAfter(0));
    const earned = await logWater(800, minutesAfter(5));
    await undoWater(earned.id, minutesAfter(6));
    const again = await logWater(800, minutesAfter(7));
    expect((await achievementsRepo.get('water_goal_reached'))?.unlockedAt).toBe(again.loggedAt);
  });
});

describe('backup', () => {
  it('names the file after the local day', () => {
    expect(backupFileName(on(2026, 12, 9, 23, 59))).toBe('futurebody-backup-2026-12-09.json');
    expect(backupFileName(on(2027, 1, 2, 0, 1))).toBe('futurebody-backup-2027-01-02.json');
  });

  it('contains everything that is stored, including undone water entries and deleted weights', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await logWeight(79.5, minutesAfter(60 * 24));
    const kept = await logWater(500, minutesAfter(1));
    const undone = await logWater(250, minutesAfter(2));
    await undoWater(undone.id, minutesAfter(3));

    const backup = await createBackup(minutesAfter(60));
    expect(backup).toMatchObject({
      app: 'futurebody',
      schemaVersion: DB_VERSION,
      exportedAt: minutesAfter(60).toISOString(),
    });
    expect(typeof backup.appVersion).toBe('string');
    expect(backup.data.profile?.displayName).toBe('דני');
    expect(backup.data.bodyMeasurements.map((m) => m.value)).toEqual([80, 79.5]);
    expect(backup.data.dailyGoals).toHaveLength(1);
    expect(backup.data.waterLogs.map((l) => [l.id, l.deletedAt !== null])).toEqual([
      [kept.id, false],
      [undone.id, true],
    ]);
    expect(backup.data.achievements.map((a) => a.code)).toEqual(['profile_completed']);
  });

  it('is valid JSON that survives a round trip unchanged', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await logWater(250, minutesAfter(1));
    const backup = await createBackup(NOW);
    expect(JSON.parse(JSON.stringify(backup))).toEqual(backup);
  });

  it('works on an empty device', async () => {
    const backup = await createBackup(NOW);
    expect(backup.data).toEqual({ profile: null, bodyMeasurements: [], dailyGoals: [], waterLogs: [], achievements: [] });
  });

  it('remembers when the last backup was made', async () => {
    const seen = watch('meta');
    expect(await metaRepo.get('lastBackupAt')).toBeUndefined();
    await recordBackup(NOW);
    expect(await metaRepo.get('lastBackupAt')).toBe(NOW.toISOString());
    expect(seen.count('meta')).toBe(1);
  });
});

describe('deleteAllData', () => {
  it('empties every store and announces every topic', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await logWeight(79.5, minutesAfter(60));
    await logWater(250, minutesAfter(61));
    await recordBackup(minutesAfter(62));

    const seen = watch('profile', 'measurements', 'goals', 'water', 'achievements', 'meta');
    await deleteAllData();

    for (const topic of ['profile', 'measurements', 'goals', 'water', 'achievements', 'meta'] as const) {
      expect(seen.count(topic)).toBe(1);
    }
    const counts = await runTx(STORE_NAMES, 'readonly', async (tx) => {
      const out: Record<string, number> = {};
      for (const name of STORE_NAMES) out[name] = (await tx.store(name).getAll()).length;
      return out;
    });
    expect(counts).toEqual({
      profile: 0,
      body_measurements: 0,
      daily_goals: 0,
      water_logs: 0,
      achievements: 0,
      meta: 0,
    });
  });

  it('lets the person start over', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await deleteAllData();
    await completeOnboarding(onboardingInput({ displayName: 'נועה' }), minutesAfter(60));
    expect((await profileRepo.get())?.displayName).toBe('נועה');
    expect(await measurementsRepo.listActive('weight')).toHaveLength(1);
  });
});

describe('transactions', () => {
  it('undoes every write of a transaction that fails', async () => {
    await expect(
      runTx(['profile', 'daily_goals'], 'readwrite', async (tx) => {
        await tx.store('profile').put({ id: 'me', displayName: 'x' });
        await tx.store('daily_goals').put({ id: 'g1' });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await profileRepo.get()).toBeUndefined();
    expect(await goalsRepo.list()).toHaveLength(0);
  });

  it('leaves earlier data alone when a later transaction fails', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await expect(
      runTx(['profile'], 'readwrite', async (tx) => {
        await tx.store('profile').clear();
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect((await profileRepo.get())?.displayName).toBe('דני');
  });

  it('unlock reports true only the first time', async () => {
    expect(await achievementsRepo.unlock('profile_completed', NOW.toISOString())).toBe(true);
    expect(await achievementsRepo.unlock('profile_completed', minutesAfter(1).toISOString())).toBe(false);
    expect((await achievementsRepo.get('profile_completed'))?.unlockedAt).toBe(NOW.toISOString());
  });
});

describe('loadHome', () => {
  it('gives nothing when there is no profile', async () => {
    expect(await loadHome(TODAY)).toBeNull();
  });

  it('gives one consistent snapshot of what the Home screen shows', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await logWeight(79.5, minutesAfter(60 * 24));
    await logWater(250, minutesAfter(1));
    const undone = await logWater(500, minutesAfter(2));
    await undoWater(undone.id, minutesAfter(3));
    await recordBackup(minutesAfter(4));

    const home = await loadHome(TODAY);
    expect(home?.profile.displayName).toBe('דני');
    expect(home?.goals?.waterMl).toBe(2800);
    expect(home?.weights.map((w) => w.value)).toEqual([80, 79.5]);
    expect(home?.waterLogs.map((l) => l.amountMl)).toEqual([250]);
    expect(home?.achievements.map((a) => a.code)).toEqual(['profile_completed']);
    expect(home?.lastBackupAt).toBe(minutesAfter(4).toISOString());
  });
});

describe('restoreBackup', () => {
  /** A device in use: onboarding, two weights, a second set of targets, and water with one undone entry. */
  async function useTheApp() {
    await completeOnboarding(onboardingInput(), NOW);
    await logWeight(79.5, minutesAfter(60 * 24));
    await logWater(250, minutesAfter(1));
    const undone = await logWater(500, minutesAfter(2));
    await undoWater(undone.id, minutesAfter(3));
    await saveTargets({ calories: 2300, proteinG: 150, carbsG: 270, fatG: 65, waterMl: 2800 }, minutesAfter(60 * 24));
  }

  /** Exports, then reads the text back the way a person's file would be read. */
  async function exportAndParse(at: Date): Promise<BackupFile> {
    const text = JSON.stringify(await createBackup(at), null, 2);
    const parsed = parseBackup(text, DB_VERSION);
    if (!parsed.ok) throw new Error(`the app's own export was refused: ${parsed.error}`);
    return parsed.backup;
  }

  it('brings back exactly what the export held, on a device that was wiped', async () => {
    await useTheApp();
    const exportedAt = minutesAfter(10);
    const before = await createBackup(exportedAt);
    const backup = await exportAndParse(exportedAt);

    await deleteAllData();
    expect(await profileRepo.get()).toBeUndefined();
    await restoreBackup(backup);

    // The comparison includes the undone water entry and every deleted marker.
    expect(await createBackup(exportedAt)).toEqual(before);
    expect(await loadHome(TODAY)).not.toBeNull();
  });

  it('replaces what is on the device instead of merging with it', async () => {
    await useTheApp();
    const backup = await exportAndParse(minutesAfter(10));

    await logWeight(78, minutesAfter(60 * 48));
    await logWater(1000, minutesAfter(60 * 48 + 1));
    await achievementsRepo.unlock('water_goal_reached', minutesAfter(60 * 48 + 2).toISOString());
    await saveTargets({ calories: 2000, proteinG: 150, carbsG: 200, fatG: 60, waterMl: 3000 }, minutesAfter(60 * 48 + 3));

    await restoreBackup(backup);

    expect((await measurementsRepo.listActive('weight')).map((w) => w.value)).toEqual([80, 79.5]);
    expect((await waterRepo.listAll()).map((l) => l.amountMl)).toEqual([250, 500]);
    expect((await achievementsRepo.list()).map((a) => a.code)).toEqual(['profile_completed']);
    expect((await goalsRepo.list()).map((g) => g.calories)).toEqual([2350, 2300]);
  });

  it('counts the backup date as the last backup, because the data now equals that file', async () => {
    await useTheApp();
    const backup = await exportAndParse(minutesAfter(10));
    await deleteAllData();
    await restoreBackup(backup);
    expect(await metaRepo.get('lastBackupAt')).toBe(minutesAfter(10).toISOString());
  });

  it('announces every topic once, so open screens reload', async () => {
    await useTheApp();
    const backup = await exportAndParse(minutesAfter(10));
    const watcher = watch('profile', 'measurements', 'goals', 'water', 'achievements', 'meta');
    await restoreBackup(backup);
    for (const topic of ['profile', 'measurements', 'goals', 'water', 'achievements', 'meta'] as const) {
      expect(watcher.count(topic)).toBe(1);
    }
  });

  it('restores a person who has not logged anything yet', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    const backup = await exportAndParse(minutesAfter(10));
    backup.data.waterLogs = [];
    backup.data.dailyGoals = [];
    await deleteAllData();
    await restoreBackup(backup);
    expect((await profileRepo.get())?.displayName).toBe('דני');
    expect(await waterRepo.listAll()).toEqual([]);
    expect(await goalsRepo.list()).toEqual([]);
  });

  it('is all or nothing: when a write fails, the data that was here stays exactly as it was', async () => {
    await useTheApp();
    const exportedAt = minutesAfter(10);
    const before = await createBackup(exportedAt);

    const broken = await exportAndParse(exportedAt);
    broken.data.waterLogs = [];
    broken.data.bodyMeasurements = [];
    // An achievement without its key cannot be stored. By then the stores have been cleared,
    // so this proves the clearing is undone along with everything else.
    broken.data.achievements.push({ unlockedAt: NOW.toISOString() } as unknown as Achievement);

    await expect(restoreBackup(broken)).rejects.toThrow();
    expect(await createBackup(exportedAt)).toEqual(before);
  });

  it('announces nothing when it fails', async () => {
    await useTheApp();
    const broken = await exportAndParse(minutesAfter(10));
    broken.data.achievements.push({ unlockedAt: NOW.toISOString() } as unknown as Achievement);
    const watcher = watch('profile', 'measurements', 'goals', 'water', 'achievements', 'meta');
    await expect(restoreBackup(broken)).rejects.toThrow();
    for (const topic of ['profile', 'measurements', 'goals', 'water', 'achievements', 'meta'] as const) {
      expect(watcher.count(topic)).toBe(0);
    }
  });
});

describe('readBackupFile', () => {
  it('reads and checks a file the app exported', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await logWater(250, minutesAfter(1));
    const file = new Blob([JSON.stringify(await createBackup(minutesAfter(10)), null, 2)], { type: 'application/json' });
    const result = await readBackupFile(file);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.summary).toEqual({
        exportedAt: minutesAfter(10).toISOString(),
        displayName: 'דני',
        measurements: 1,
        waterEntries: 1,
      });
    }
  });

  it('says why a file cannot be used', async () => {
    expect(await readBackupFile(new Blob(['{"app":']))).toEqual({ ok: false, error: 'not_json' });
    expect(await readBackupFile(new Blob(['{"app":"other"}']))).toEqual({ ok: false, error: 'not_backup' });
    const newer = { ...(await createBackup(NOW)), schemaVersion: DB_VERSION + 1 };
    expect(await readBackupFile(new Blob([JSON.stringify(newer)]))).toEqual({ ok: false, error: 'newer_version' });
  });

  it('refuses a file larger than any real backup without reading it', async () => {
    let read = false;
    const huge = {
      size: MAX_BACKUP_BYTES + 1,
      text: () => {
        read = true;
        return Promise.resolve('{}');
      },
    } as unknown as Blob;
    expect(await readBackupFile(huge)).toEqual({ ok: false, error: 'too_large' });
    expect(read).toBe(false);
  });

  it('reports a file the browser cannot read', async () => {
    const unreadable = { size: 10, text: () => Promise.reject(new Error('gone')) } as unknown as Blob;
    expect(await readBackupFile(unreadable)).toEqual({ ok: false, error: 'unreadable' });
  });
});
