/**
 * Every write the app makes goes through here. A service validates, writes in one transaction,
 * and then announces what changed so open screens reload. Screens never touch repositories
 * to write.
 */
import type { BackupFile } from '../domain/backup';
import { toDayKey } from '../domain/dates';
import { round1 } from '../domain/numbers';
import { sum } from '../domain/progress';
import { targetsForProfile } from '../domain/targets';
import type { BodyMeasurement, DailyGoals, Profile, Targets, WaterLog } from '../domain/types';
import { LIMITS, type ParsedProfileInput, type PersonalDetails } from '../domain/validation';
import { runTx, STORE_NAMES } from './db';
import { ALL_TOPICS, emit } from './events';
import { newId } from './id';
import { achievementsRepo, goalsRepo, measurementsRepo, metaRepo, profileRepo, waterRepo } from './repositories';
import { storage } from './storage';

function sameTargets(a: Targets, b: Targets): boolean {
  return (
    a.calories === b.calories &&
    a.proteinG === b.proteinG &&
    a.carbsG === b.carbsG &&
    a.fatG === b.fatG &&
    a.waterMl === b.waterMl
  );
}

/** Saves the profile, the first weight, the first targets and the first achievement together. */
export async function completeOnboarding(input: ParsedProfileInput, now: Date = new Date()): Promise<void> {
  const iso = now.toISOString();
  const weightKg = round1(input.weightKg);
  const suggested = targetsForProfile(input, weightKg, now).targets;

  const profile: Profile = {
    id: 'me',
    displayName: input.displayName,
    sex: input.sex,
    birthDate: input.birthDate,
    heightCm: round1(input.heightCm),
    goal: input.goal,
    activityLevel: input.activityLevel,
    trainingDaysPerWeek: input.trainingDays,
    onboardingCompletedAt: iso,
    createdAt: iso,
    updatedAt: iso,
  };
  const weight: BodyMeasurement = {
    id: newId(),
    type: 'weight',
    value: weightKg,
    unit: 'kg',
    measuredAt: iso,
    source: 'onboarding',
    createdAt: iso,
    updatedAt: iso,
    deletedAt: null,
  };
  const goals: DailyGoals = {
    id: newId(),
    ...input.targets,
    effectiveFrom: toDayKey(now),
    source: sameTargets(suggested, input.targets) ? 'auto' : 'manual',
    createdAt: iso,
    updatedAt: iso,
  };

  await runTx(['profile', 'body_measurements', 'daily_goals', 'achievements'], 'readwrite', async (tx) => {
    await profileRepo.put(profile, tx);
    await measurementsRepo.put(weight, tx);
    await goalsRepo.put(goals, tx);
    await achievementsRepo.unlock('profile_completed', iso, tx);
  });
  emit('profile', 'measurements', 'goals', 'achievements');
}

export async function updateProfile(details: PersonalDetails, now: Date = new Date()): Promise<void> {
  const iso = now.toISOString();
  await runTx(['profile'], 'readwrite', async (tx) => {
    const current = await profileRepo.get(tx);
    if (!current) throw new Error('Profile does not exist');
    await profileRepo.put(
      {
        ...current,
        displayName: details.displayName,
        sex: details.sex,
        birthDate: details.birthDate,
        heightCm: round1(details.heightCm),
        goal: details.goal,
        activityLevel: details.activityLevel,
        trainingDaysPerWeek: details.trainingDays,
        updatedAt: iso,
      },
      tx,
    );
  });
  emit('profile');
}

/**
 * Saves new daily targets from today on. A second save on the same day replaces the first,
 * so the history keeps one record per day. A record is marked "auto" only when it equals what
 * the formulas suggest for the current profile and weight.
 */
export async function saveTargets(targets: Targets, now: Date = new Date()): Promise<void> {
  const iso = now.toISOString();
  const day = toDayKey(now);
  await runTx(['profile', 'body_measurements', 'daily_goals'], 'readwrite', async (tx) => {
    const profile = await profileRepo.get(tx);
    const weight = await measurementsRepo.latest('weight', tx);
    let source: DailyGoals['source'] = 'manual';
    if (profile && weight && sameTargets(targetsForProfile(profile, weight.value, now).targets, targets)) {
      source = 'auto';
    }
    const existing = await goalsRepo.startingOn(day, tx);
    await goalsRepo.put(
      {
        ...targets,
        id: existing?.id ?? newId(),
        effectiveFrom: day,
        source,
        createdAt: existing?.createdAt ?? iso,
        updatedAt: iso,
      },
      tx,
    );
  });
  emit('goals');
}

export async function logWeight(weightKg: number, now: Date = new Date()): Promise<BodyMeasurement> {
  const value = round1(weightKg);
  const [min, max] = LIMITS.weightKg;
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`Weight must be between ${min} and ${max} kg`);
  }
  const iso = now.toISOString();
  const measurement: BodyMeasurement = {
    id: newId(),
    type: 'weight',
    value,
    unit: 'kg',
    measuredAt: iso,
    source: 'manual',
    createdAt: iso,
    updatedAt: iso,
    deletedAt: null,
  };
  await measurementsRepo.put(measurement);
  emit('measurements');
  return measurement;
}

export async function logWater(amountMl: number, now: Date = new Date()): Promise<WaterLog> {
  const [min, max] = LIMITS.waterEntryMl;
  if (!Number.isInteger(amountMl) || amountMl < min || amountMl > max) {
    throw new RangeError(`Water entry must be a whole number between ${min} and ${max} ml`);
  }
  const iso = now.toISOString();
  const day = toDayKey(now);
  const log: WaterLog = {
    id: newId(),
    day,
    amountMl,
    loggedAt: iso,
    createdAt: iso,
    updatedAt: iso,
    deletedAt: null,
  };
  const unlocked = await runTx(['water_logs', 'daily_goals', 'achievements'], 'readwrite', async (tx) => {
    await waterRepo.put(log, tx);
    const logs = await waterRepo.listByDay(day, tx);
    const goals = await goalsRepo.current(day, tx);
    if (goals && sum(logs.map((l) => l.amountMl)) >= goals.waterMl) {
      return achievementsRepo.unlock('water_goal_reached', iso, tx);
    }
    return false;
  });
  emit('water');
  if (unlocked) emit('achievements');
  return log;
}

/**
 * Undoes a water entry. If that entry is what unlocked the "daily water goal" achievement and
 * the goal is no longer met without it, the achievement is taken back: a mistaken tap must not
 * leave a reward the person did not earn.
 */
export async function undoWater(id: string, now: Date = new Date()): Promise<void> {
  const iso = now.toISOString();
  const revoked = await runTx(['water_logs', 'daily_goals', 'achievements'], 'readwrite', async (tx) => {
    const log = await waterRepo.get(id, tx);
    if (!log || log.deletedAt !== null) return false;
    await waterRepo.put({ ...log, deletedAt: iso, updatedAt: iso }, tx);

    const achievement = await achievementsRepo.get('water_goal_reached', tx);
    if (!achievement || achievement.unlockedAt !== log.loggedAt) return false;
    const remaining = await waterRepo.listByDay(log.day, tx);
    const goals = await goalsRepo.current(log.day, tx);
    if (goals && sum(remaining.map((l) => l.amountMl)) >= goals.waterMl) return false;
    await achievementsRepo.remove('water_goal_reached', tx);
    return true;
  });
  emit('water');
  if (revoked) emit('achievements');
}

export async function recordBackup(now: Date = new Date()): Promise<void> {
  await metaRepo.set('lastBackupAt', now.toISOString());
  emit('meta');
}

/**
 * Replaces everything stored on this device with the contents of a backup that `parseBackup`
 * accepted. All or nothing: if any write fails, the transaction is undone and the data that was
 * here stays exactly as it was. The backup's own date counts as the last backup, because the
 * data now equals that file.
 */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  const { profile, bodyMeasurements, dailyGoals, waterLogs, achievements } = backup.data;
  await runTx(STORE_NAMES, 'readwrite', async (tx) => {
    for (const name of STORE_NAMES) await tx.store(name).clear();
    if (profile) await profileRepo.put(profile, tx);
    await Promise.all([
      ...bodyMeasurements.map((m) => measurementsRepo.put(m, tx)),
      ...dailyGoals.map((g) => goalsRepo.put(g, tx)),
      ...waterLogs.map((w) => waterRepo.put(w, tx)),
      ...achievements.map((a) => achievementsRepo.put(a, tx)),
    ]);
    await metaRepo.set('lastBackupAt', backup.exportedAt, tx);
  });
  emit(...ALL_TOPICS);
}

/** Erases everything this app stored on the device. Cannot be undone. */
export async function deleteAllData(): Promise<void> {
  await runTx(STORE_NAMES, 'readwrite', async (tx) => {
    for (const name of STORE_NAMES) await tx.store(name).clear();
  });
  storage.clearAll();
  emit(...ALL_TOPICS);
}
