/**
 * The backup file: its shape, and the checks that decide whether a file may replace what is on
 * the device. Pure: no browser and no storage. core/backup.ts writes the file; `parseBackup`
 * reads it back and rebuilds every record field by field, so nothing unexpected from a damaged
 * or hand-edited file can reach storage. The limits are the ones the forms and the database use.
 */
import { ageFromBirthDate, isValidDayKey } from './dates';
import {
  ACHIEVEMENT_CODES,
  ACTIVITY_LEVELS,
  GOALS,
  MEASUREMENT_TYPES,
  SEXES,
  type Achievement,
  type BodyMeasurement,
  type DailyGoals,
  type Profile,
  type WaterLog,
} from './types';
import { LIMITS } from './validation';

/** Everything the app stores, exactly as stored (undone entries keep their deletedAt marker). */
export interface BackupData {
  profile: Profile | null;
  bodyMeasurements: BodyMeasurement[];
  dailyGoals: DailyGoals[];
  waterLogs: WaterLog[];
  achievements: Achievement[];
}

export interface BackupFile {
  app: 'futurebody';
  /** The database version the file was written from. Raised together with DB_VERSION. */
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  data: BackupData;
}

/** Why a file cannot be restored. The UI turns each code into a Hebrew sentence. */
export type RestoreErrorCode =
  | 'too_large'
  | 'unreadable'
  | 'not_json'
  | 'not_backup'
  | 'newer_version'
  | 'no_profile'
  | 'invalid_data';

/** What the person is shown before agreeing to replace their data. */
export interface BackupSummary {
  exportedAt: string;
  displayName: string;
  /** Weight and body measurements that were not deleted. */
  measurements: number;
  /** Water entries that were not undone. */
  waterEntries: number;
}

export type ParseResult =
  | { ok: true; backup: BackupFile; summary: BackupSummary }
  | { ok: false; error: RestoreErrorCode };

/** A file bigger than this is not a backup of this app (years of daily use stay far below it). */
export const MAX_BACKUP_BYTES = 25_000_000;
/** More records than this in one list cannot come from real use (27 years of ten water entries a day). */
export const MAX_RECORDS_PER_LIST = 100_000;

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** The exact text `Date.toISOString()` writes, and a real moment (no 31 February). */
export function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_TIMESTAMP.test(value)) return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString() === value;
}

const isId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value);

const isDayKey = (value: unknown): value is string => typeof value === 'string' && isValidDayKey(value);

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

function isNumberIn(value: unknown, [min, max]: readonly [number, number]): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isIntegerIn(value: unknown, range: readonly [number, number]): value is number {
  return isNumberIn(value, range) && Number.isInteger(value);
}

function readProfile(value: unknown, exportedAt: Date): Profile | null {
  if (!isRecord(value) || value.id !== 'me') return null;
  const { displayName, sex, birthDate, heightCm, goal, activityLevel, trainingDaysPerWeek } = value;
  const { onboardingCompletedAt, createdAt, updatedAt } = value;

  if (typeof displayName !== 'string') return null;
  const name = displayName.trim();
  if (name.length < 1 || name.length > LIMITS.nameMax) return null;
  if (!isOneOf(sex, SEXES) || !isOneOf(goal, GOALS) || !isOneOf(activityLevel, ACTIVITY_LEVELS)) return null;
  if (!isDayKey(birthDate)) return null;
  // Judged on the day the file was written: a person who was 100 then is not rejected a year later.
  const age = ageFromBirthDate(birthDate, exportedAt);
  if (age < LIMITS.ageMin || age > LIMITS.ageMax) return null;
  if (!isNumberIn(heightCm, LIMITS.heightCm)) return null;
  if (!isIntegerIn(trainingDaysPerWeek, LIMITS.trainingDays)) return null;
  // A profile is only ever saved when onboarding finishes, so a missing completion time is damage.
  if (!isIsoTimestamp(onboardingCompletedAt) || !isIsoTimestamp(createdAt) || !isIsoTimestamp(updatedAt)) {
    return null;
  }
  return {
    id: 'me',
    displayName: name,
    sex,
    birthDate,
    heightCm,
    goal,
    activityLevel,
    trainingDaysPerWeek,
    onboardingCompletedAt,
    createdAt,
    updatedAt,
  };
}

function readMeasurement(value: unknown): BodyMeasurement | null {
  if (!isRecord(value)) return null;
  const { id, type, customLabel, value: amount, unit, measuredAt, source, createdAt, updatedAt, deletedAt } = value;

  if (!isId(id) || !isOneOf(type, MEASUREMENT_TYPES)) return null;
  if (!isOneOf(unit, ['kg', 'cm'] as const) || !isOneOf(source, ['onboarding', 'manual'] as const)) return null;
  if (type === 'weight') {
    if (unit !== 'kg' || !isNumberIn(amount, LIMITS.weightKg)) return null;
  } else if (unit !== 'cm' || typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 400) {
    return null;
  }
  let label: string | undefined;
  if (type === 'custom') {
    if (typeof customLabel !== 'string') return null;
    label = customLabel.trim();
    if (label.length < 1 || label.length > 40) return null;
  } else if (customLabel !== undefined && customLabel !== null) {
    return null;
  }
  if (!isIsoTimestamp(measuredAt) || !isIsoTimestamp(createdAt) || !isIsoTimestamp(updatedAt)) return null;
  if (deletedAt !== null && !isIsoTimestamp(deletedAt)) return null;

  const clean: BodyMeasurement = { id, type, value: amount, unit, measuredAt, source, createdAt, updatedAt, deletedAt };
  if (label !== undefined) clean.customLabel = label;
  return clean;
}

function readGoals(value: unknown): DailyGoals | null {
  if (!isRecord(value)) return null;
  const { id, effectiveFrom, source, calories, proteinG, carbsG, fatG, waterMl, createdAt, updatedAt } = value;

  if (!isId(id) || !isDayKey(effectiveFrom) || !isOneOf(source, ['auto', 'manual'] as const)) return null;
  if (!isIntegerIn(calories, LIMITS.calories) || !isIntegerIn(proteinG, LIMITS.proteinG)) return null;
  if (!isIntegerIn(carbsG, LIMITS.carbsG) || !isIntegerIn(fatG, LIMITS.fatG)) return null;
  if (!isIntegerIn(waterMl, LIMITS.waterMl)) return null;
  if (!isIsoTimestamp(createdAt) || !isIsoTimestamp(updatedAt)) return null;
  return { id, effectiveFrom, source, calories, proteinG, carbsG, fatG, waterMl, createdAt, updatedAt };
}

function readWaterLog(value: unknown): WaterLog | null {
  if (!isRecord(value)) return null;
  const { id, day, amountMl, loggedAt, createdAt, updatedAt, deletedAt } = value;

  if (!isId(id) || !isDayKey(day) || !isIntegerIn(amountMl, LIMITS.waterEntryMl)) return null;
  if (!isIsoTimestamp(loggedAt) || !isIsoTimestamp(createdAt) || !isIsoTimestamp(updatedAt)) return null;
  if (deletedAt !== null && !isIsoTimestamp(deletedAt)) return null;
  return { id, day, amountMl, loggedAt, createdAt, updatedAt, deletedAt };
}

function readAchievement(value: unknown): Achievement | null {
  if (!isRecord(value)) return null;
  const { code, unlockedAt } = value;
  if (!isOneOf(code, ACHIEVEMENT_CODES) || !isIsoTimestamp(unlockedAt)) return null;
  return { code, unlockedAt };
}

/**
 * Reads a list, rebuilding each record. Returns null when the list is missing, too long, holds a
 * damaged record, or repeats a key. `keysOf` names what must be unique in the list (the id, and
 * for targets also the day), because storing two records under one key would silently lose one.
 */
function readList<T>(
  value: unknown,
  read: (item: unknown) => T | null,
  keysOf: (item: T) => readonly string[],
): T[] | null {
  if (!Array.isArray(value) || value.length > MAX_RECORDS_PER_LIST) return null;
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of value) {
    const record = read(item);
    if (record === null) return null;
    for (const key of keysOf(record)) {
      if (seen.has(key)) return null;
      seen.add(key);
    }
    out.push(record);
  }
  return out;
}

/**
 * Turns the text of a file into a backup that is safe to write, or says why it is not.
 * `currentSchemaVersion` is the database version of this app: a file from a newer app is refused
 * rather than half understood. When the database version rises, older files are upgraded here.
 */
export function parseBackup(text: string, currentSchemaVersion: number): ParseResult {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    return { ok: false, error: 'not_json' };
  }
  if (!isRecord(root) || root.app !== 'futurebody') return { ok: false, error: 'not_backup' };

  const { schemaVersion, appVersion, exportedAt, data } = root;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    return { ok: false, error: 'not_backup' };
  }
  if (schemaVersion > currentSchemaVersion) return { ok: false, error: 'newer_version' };

  if (typeof appVersion !== 'string' || appVersion.length > 40) return { ok: false, error: 'invalid_data' };
  if (!isIsoTimestamp(exportedAt) || !isRecord(data)) return { ok: false, error: 'invalid_data' };

  const bodyMeasurements = readList(data.bodyMeasurements, readMeasurement, (m) => [m.id]);
  // The database allows one set of targets per day (see supabase/migrations), so the file must too.
  const dailyGoals = readList(data.dailyGoals, readGoals, (g) => [`id:${g.id}`, `day:${g.effectiveFrom}`]);
  const waterLogs = readList(data.waterLogs, readWaterLog, (w) => [w.id]);
  const achievements = readList(data.achievements, readAchievement, (a) => [a.code]);
  if (!bodyMeasurements || !dailyGoals || !waterLogs || !achievements) return { ok: false, error: 'invalid_data' };

  if (data.profile === null) return { ok: false, error: 'no_profile' };
  const profile = readProfile(data.profile, new Date(exportedAt));
  if (!profile) return { ok: false, error: 'invalid_data' };

  return {
    ok: true,
    backup: {
      app: 'futurebody',
      schemaVersion,
      appVersion,
      exportedAt,
      data: { profile, bodyMeasurements, dailyGoals, waterLogs, achievements },
    },
    summary: {
      exportedAt,
      displayName: profile.displayName,
      measurements: bodyMeasurements.filter((m) => m.deletedAt === null).length,
      waterEntries: waterLogs.filter((w) => w.deletedAt === null).length,
    },
  };
}
