export type Sex = 'male' | 'female';
export type Goal = 'lose_fat' | 'maintain' | 'gain_muscle';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';

export const SEXES: readonly Sex[] = ['male', 'female'];
export const GOALS: readonly Goal[] = ['lose_fat', 'maintain', 'gain_muscle'];
export const ACTIVITY_LEVELS: readonly ActivityLevel[] = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
];

/** Daily nutrition and hydration targets: calories in kcal, macros in grams, water in ml. */
export interface Targets {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
}

export interface Profile {
  /** There is exactly one profile per device in Phase 1. */
  id: 'me';
  displayName: string;
  sex: Sex;
  /** YYYY-MM-DD */
  birthDate: string;
  heightCm: number;
  goal: Goal;
  activityLevel: ActivityLevel;
  trainingDaysPerWeek: number;
  onboardingCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type MeasurementType = 'weight' | 'waist' | 'chest' | 'arm' | 'thigh' | 'custom';
export const MEASUREMENT_TYPES: readonly MeasurementType[] = ['weight', 'waist', 'chest', 'arm', 'thigh', 'custom'];

export interface BodyMeasurement {
  id: string;
  type: MeasurementType;
  customLabel?: string;
  value: number;
  unit: 'kg' | 'cm';
  /** ISO timestamp of when the measurement was taken. */
  measuredAt: string;
  source: 'onboarding' | 'manual';
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface DailyGoals extends Targets {
  id: string;
  /** YYYY-MM-DD: the first day these targets apply. */
  effectiveFrom: string;
  source: 'auto' | 'manual';
  createdAt: string;
  updatedAt: string;
}

export interface WaterLog {
  id: string;
  /** Local calendar day, YYYY-MM-DD. */
  day: string;
  amountMl: number;
  loggedAt: string;
  createdAt: string;
  updatedAt: string;
  /** Set when the entry is undone. Entries are never edited, only added or soft-deleted. */
  deletedAt: string | null;
}

export type AchievementCode = 'profile_completed' | 'water_goal_reached';
export const ACHIEVEMENT_CODES: readonly AchievementCode[] = ['profile_completed', 'water_goal_reached'];

export interface Achievement {
  code: AchievementCode;
  unlockedAt: string;
}
