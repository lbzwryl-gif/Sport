import { ageFromBirthDate, isValidDayKey } from './dates';
import { parseDecimal } from './numbers';
import type { ActivityLevel, Goal, Sex, Targets } from './types';

/** Accepted ranges. The database repeats these as check constraints (see supabase/migrations). */
export const LIMITS = {
  nameMax: 30,
  ageMin: 14,
  ageMax: 100,
  heightCm: [120, 230],
  weightKg: [30, 300],
  trainingDays: [0, 7],
  calories: [800, 6000],
  proteinG: [20, 400],
  carbsG: [0, 900],
  fatG: [10, 300],
  waterMl: [500, 8000],
  /** A single water entry, in ml. */
  waterEntryMl: [50, 2000],
} as const;

export type FieldErrorCode = 'required' | 'invalid' | 'range' | 'too_young' | 'too_old' | 'too_long';

/** Language-neutral validation result; the UI turns it into Hebrew text. */
export interface FieldError {
  code: FieldErrorCode;
  min?: number;
  max?: number;
}

/** Form state. Numbers are kept as strings while the user types. */
export interface ProfileDraft {
  displayName: string;
  sex: Sex | '';
  birthDate: string;
  heightCm: string;
  weightKg: string;
  goal: Goal | '';
  activityLevel: ActivityLevel | '';
  trainingDays: number;
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  waterMl: string;
}

export type DraftField = keyof ProfileDraft;
export type DraftErrors = Partial<Record<DraftField, FieldError>>;

export const PERSONAL_FIELDS: readonly DraftField[] = [
  'displayName',
  'sex',
  'birthDate',
  'heightCm',
  'goal',
  'activityLevel',
  'trainingDays',
];
export const TARGET_FIELDS: readonly DraftField[] = ['calories', 'proteinG', 'carbsG', 'fatG', 'waterMl'];
export const ALL_FIELDS: readonly DraftField[] = [
  'displayName',
  'sex',
  'birthDate',
  'heightCm',
  'weightKg',
  'goal',
  'activityLevel',
  'trainingDays',
  ...TARGET_FIELDS,
];

export function emptyDraft(): ProfileDraft {
  return {
    displayName: '',
    sex: '',
    birthDate: '',
    heightCm: '',
    weightKg: '',
    goal: '',
    activityLevel: '',
    trainingDays: 3,
    calories: '',
    proteinG: '',
    carbsG: '',
    fatG: '',
    waterMl: '',
  };
}

/** Validates a typed number against an inclusive range. */
export function validateNumber(
  raw: string,
  [min, max]: readonly [number, number],
  integer = false,
): FieldError | null {
  if (raw.trim() === '') return { code: 'required' };
  const n = parseDecimal(raw);
  if (Number.isNaN(n)) return { code: 'invalid' };
  if (integer && !Number.isInteger(n)) return { code: 'invalid' };
  if (n < min || n > max) return { code: 'range', min, max };
  return null;
}

function validateField(d: ProfileDraft, field: DraftField, now: Date): FieldError | null {
  switch (field) {
    case 'displayName': {
      const name = d.displayName.trim();
      if (name === '') return { code: 'required' };
      if (name.length > LIMITS.nameMax) return { code: 'too_long', max: LIMITS.nameMax };
      return null;
    }
    case 'sex':
      return d.sex === '' ? { code: 'required' } : null;
    case 'birthDate': {
      if (d.birthDate === '') return { code: 'required' };
      if (!isValidDayKey(d.birthDate)) return { code: 'invalid' };
      const age = ageFromBirthDate(d.birthDate, now);
      if (age < LIMITS.ageMin) return { code: 'too_young', min: LIMITS.ageMin };
      if (age > LIMITS.ageMax) return { code: 'too_old', max: LIMITS.ageMax };
      return null;
    }
    case 'heightCm':
      return validateNumber(d.heightCm, LIMITS.heightCm);
    case 'weightKg':
      return validateNumber(d.weightKg, LIMITS.weightKg);
    case 'goal':
      return d.goal === '' ? { code: 'required' } : null;
    case 'activityLevel':
      return d.activityLevel === '' ? { code: 'required' } : null;
    case 'trainingDays': {
      const [min, max] = LIMITS.trainingDays;
      const ok = Number.isInteger(d.trainingDays) && d.trainingDays >= min && d.trainingDays <= max;
      return ok ? null : { code: 'range', min, max };
    }
    case 'calories':
      return validateNumber(d.calories, LIMITS.calories, true);
    case 'proteinG':
      return validateNumber(d.proteinG, LIMITS.proteinG, true);
    case 'carbsG':
      return validateNumber(d.carbsG, LIMITS.carbsG, true);
    case 'fatG':
      return validateNumber(d.fatG, LIMITS.fatG, true);
    case 'waterMl':
      return validateNumber(d.waterMl, LIMITS.waterMl, true);
  }
}

/** `now` only matters for the birth date (age limits) and is a parameter so tests can fix the date. */
export function validateDraft(
  draft: ProfileDraft,
  fields: readonly DraftField[],
  now: Date = new Date(),
): DraftErrors {
  const errors: DraftErrors = {};
  for (const field of fields) {
    const error = validateField(draft, field, now);
    if (error) errors[field] = error;
  }
  return errors;
}

export function targetsToFields(
  t: Targets,
): Pick<ProfileDraft, 'calories' | 'proteinG' | 'carbsG' | 'fatG' | 'waterMl'> {
  return {
    calories: String(t.calories),
    proteinG: String(t.proteinG),
    carbsG: String(t.carbsG),
    fatG: String(t.fatG),
    waterMl: String(t.waterMl),
  };
}

/** Returns the targets as numbers, or null when any target field is invalid. */
export function parseTargets(draft: ProfileDraft): Targets | null {
  if (Object.keys(validateDraft(draft, TARGET_FIELDS)).length > 0) return null;
  return {
    calories: parseDecimal(draft.calories),
    proteinG: parseDecimal(draft.proteinG),
    carbsG: parseDecimal(draft.carbsG),
    fatG: parseDecimal(draft.fatG),
    waterMl: parseDecimal(draft.waterMl),
  };
}

/** The personal details that live on the profile record. */
export interface PersonalDetails {
  displayName: string;
  sex: Sex;
  birthDate: string;
  heightCm: number;
  goal: Goal;
  activityLevel: ActivityLevel;
  trainingDays: number;
}

export interface ParsedProfileInput extends PersonalDetails {
  weightKg: number;
  targets: Targets;
}

/** Returns typed personal details when those fields are valid, otherwise null. */
export function parsePersonal(draft: ProfileDraft): PersonalDetails | null {
  if (Object.keys(validateDraft(draft, PERSONAL_FIELDS)).length > 0) return null;
  if (draft.sex === '' || draft.goal === '' || draft.activityLevel === '') return null;
  return {
    displayName: draft.displayName.trim(),
    sex: draft.sex,
    birthDate: draft.birthDate,
    heightCm: parseDecimal(draft.heightCm),
    goal: draft.goal,
    activityLevel: draft.activityLevel,
    trainingDays: draft.trainingDays,
  };
}

/** Returns typed values when the whole draft is valid, otherwise null. */
export function parseDraft(draft: ProfileDraft): ParsedProfileInput | null {
  const personal = parsePersonal(draft);
  const targets = parseTargets(draft);
  if (!personal || !targets) return null;
  if (validateDraft(draft, ['weightKg']).weightKg) return null;
  return { ...personal, weightKg: parseDecimal(draft.weightKg), targets };
}
