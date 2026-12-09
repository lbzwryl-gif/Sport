import { ageFromBirthDate } from './dates';
import { roundTo } from './numbers';
import type { ActivityLevel, Goal, Profile, Sex, Targets } from './types';

/** Multipliers applied to resting energy use (Mifflin-St Jeor) to estimate daily energy use. */
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export interface TargetInput {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: Goal;
}

export type TargetsNote = 'under18_no_deficit' | 'calorie_floor';

export interface TargetsResult {
  targets: Targets;
  /** Estimated resting energy use, kcal per day. */
  bmr: number;
  /** Estimated total daily energy use, kcal per day. */
  tdee: number;
  notes: TargetsNote[];
}

/**
 * Starting targets from general-population formulas. These are estimates, never measurements,
 * and the UI always labels them that way. Safety rules: no calorie deficit under 18, and a
 * calorie floor for fat-loss goals.
 */
export function computeTargets(input: TargetInput): TargetsResult {
  const { sex, age, heightCm, weightKg, activityLevel } = input;
  const notes: TargetsNote[] = [];
  let goal = input.goal;

  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
  const tdee = bmr * ACTIVITY_FACTORS[activityLevel];

  if (age < 18 && goal === 'lose_fat') {
    goal = 'maintain';
    notes.push('under18_no_deficit');
  }

  const factor = goal === 'lose_fat' ? 0.85 : goal === 'gain_muscle' ? 1.08 : 1;
  const floor = sex === 'male' ? 1500 : 1200;
  let calories = tdee * factor;
  if (goal === 'lose_fat' && calories < floor) {
    calories = floor;
    notes.push('calorie_floor');
  }
  calories = roundTo(calories, 10);

  const proteinPerKg = goal === 'lose_fat' ? 2.0 : goal === 'gain_muscle' ? 1.8 : 1.6;
  const proteinG = Math.min(250, roundTo(weightKg * proteinPerKg, 5));
  const fatG = roundTo((calories * 0.25) / 9, 5);
  const carbsG = Math.max(0, roundTo((calories - proteinG * 4 - fatG * 9) / 4, 5));
  const waterMl = Math.min(4500, Math.max(1500, roundTo(weightKg * 35, 50)));

  return {
    targets: { calories, proteinG, carbsG, fatG, waterMl },
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    notes,
  };
}

/** Calories that the macros add up to: 4 kcal per gram of protein and carbs, 9 per gram of fat. */
export function macroCalories(t: Pick<Targets, 'proteinG' | 'carbsG' | 'fatG'>): number {
  return t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9;
}

/** Rounding in the formulas can leave the macros a few dozen kcal off the calorie target; more than this is worth a hint. */
export const MACRO_MISMATCH_KCAL = 75;

/**
 * True when saved targets are far enough from what the formulas now suggest that offering a
 * recalculation makes sense. Small differences (a few hundred grams of body weight) are ignored
 * on purpose, so the hint does not appear after every weigh-in.
 */
export function targetsDrifted(saved: Targets, suggested: Targets): boolean {
  return (
    Math.abs(saved.calories - suggested.calories) >= 100 ||
    Math.abs(saved.proteinG - suggested.proteinG) >= 10 ||
    Math.abs(saved.waterMl - suggested.waterMl) >= 250
  );
}

/** Same calculation, starting from a profile (or the personal details of a draft) and a weight. */
export function targetsForProfile(
  profile: Pick<Profile, 'sex' | 'birthDate' | 'heightCm' | 'activityLevel' | 'goal'>,
  weightKg: number,
  now: Date = new Date(),
): TargetsResult {
  return computeTargets({
    sex: profile.sex,
    age: ageFromBirthDate(profile.birthDate, now),
    heightCm: profile.heightCm,
    weightKg,
    activityLevel: profile.activityLevel,
    goal: profile.goal,
  });
}
