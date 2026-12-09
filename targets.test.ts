import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_FACTORS,
  computeTargets,
  macroCalories,
  MACRO_MISMATCH_KCAL,
  targetsDrifted,
  targetsForProfile,
  type TargetInput,
} from '../src/domain/targets';
import type { Targets } from '../src/domain/types';

const base: TargetInput = {
  sex: 'male',
  age: 30,
  heightCm: 180,
  weightKg: 80,
  activityLevel: 'moderate',
  goal: 'lose_fat',
};

describe('computeTargets', () => {
  it('matches a hand-worked example (male, 30, 180 cm, 80 kg, moderate, fat loss)', () => {
    // BMR = 10*80 + 6.25*180 - 5*30 + 5 = 1780; TDEE = 1780 * 1.55 = 2759; 85% = 2345 -> 2350
    // protein 2.0 g/kg = 160; fat 25% of 2350 / 9 = 65.3 -> 65; carbs = (2350 - 640 - 585) / 4 = 281 -> 280
    const result = computeTargets(base);
    expect(result.bmr).toBe(1780);
    expect(result.tdee).toBe(2759);
    expect(result.targets).toEqual({ calories: 2350, proteinG: 160, carbsG: 280, fatG: 65, waterMl: 2800 });
    expect(result.notes).toEqual([]);
  });

  it('uses the female constant in the resting energy formula', () => {
    // 10*60 + 6.25*165 - 5*28 - 161 = 1330.25
    const result = computeTargets({ ...base, sex: 'female', age: 28, heightCm: 165, weightKg: 60, goal: 'maintain' });
    expect(result.bmr).toBe(1330);
    expect(result.tdee).toBe(Math.round(1330.25 * ACTIVITY_FACTORS.moderate));
  });

  it('applies the activity factors', () => {
    const bmr = computeTargets(base).bmr;
    for (const [level, factor] of Object.entries(ACTIVITY_FACTORS)) {
      const result = computeTargets({ ...base, activityLevel: level as TargetInput['activityLevel'] });
      expect(result.tdee).toBe(Math.round(1780 * factor));
      expect(result.bmr).toBe(bmr);
    }
  });

  it('eats at maintenance, with a surplus for muscle gain and a deficit for fat loss', () => {
    const maintain = computeTargets({ ...base, goal: 'maintain' }).targets.calories;
    const gain = computeTargets({ ...base, goal: 'gain_muscle' }).targets.calories;
    const lose = computeTargets({ ...base, goal: 'lose_fat' }).targets.calories;
    expect(maintain).toBe(2760);
    expect(gain).toBe(2980);
    expect(lose).toBe(2350);
    expect(lose).toBeLessThan(maintain);
    expect(gain).toBeGreaterThan(maintain);
  });

  it('sets protein per kilogram by goal and caps it', () => {
    expect(computeTargets({ ...base, goal: 'lose_fat' }).targets.proteinG).toBe(160);
    expect(computeTargets({ ...base, goal: 'maintain' }).targets.proteinG).toBe(130);
    expect(computeTargets({ ...base, goal: 'gain_muscle' }).targets.proteinG).toBe(145);
    expect(computeTargets({ ...base, weightKg: 200, goal: 'lose_fat' }).targets.proteinG).toBe(250);
  });

  it('sets water at 35 ml per kilogram, between 1.5 and 4.5 litres', () => {
    expect(computeTargets({ ...base, weightKg: 80 }).targets.waterMl).toBe(2800);
    expect(computeTargets({ ...base, weightKg: 35 }).targets.waterMl).toBe(1500);
    expect(computeTargets({ ...base, weightKg: 250 }).targets.waterMl).toBe(4500);
  });

  it('never suggests a deficit under 18', () => {
    for (const age of [14, 16, 17]) {
      const teen = computeTargets({ ...base, age, weightKg: 65, goal: 'lose_fat' });
      const teenMaintain = computeTargets({ ...base, age, weightKg: 65, goal: 'maintain' });
      expect(teen.notes).toContain('under18_no_deficit');
      expect(teen.targets).toEqual(teenMaintain.targets);
    }
    // 18 is an adult: the deficit applies and there is no note
    const adult = computeTargets({ ...base, age: 18 });
    expect(adult.notes).not.toContain('under18_no_deficit');
    expect(adult.targets.calories).toBeLessThan(computeTargets({ ...base, age: 18, goal: 'maintain' }).targets.calories);
  });

  it('still allows a surplus under 18', () => {
    const teen = computeTargets({ ...base, age: 16, weightKg: 65, goal: 'gain_muscle' });
    expect(teen.notes).toEqual([]);
    expect(teen.targets.calories).toBeGreaterThan(computeTargets({ ...base, age: 16, weightKg: 65, goal: 'maintain' }).targets.calories);
  });

  it('keeps a calorie floor for fat loss: 1500 for men, 1200 for women', () => {
    const smallMan = computeTargets({ sex: 'male', age: 70, heightCm: 150, weightKg: 45, activityLevel: 'sedentary', goal: 'lose_fat' });
    expect(smallMan.targets.calories).toBe(1500);
    expect(smallMan.notes).toContain('calorie_floor');

    const smallWoman = computeTargets({ sex: 'female', age: 70, heightCm: 145, weightKg: 40, activityLevel: 'sedentary', goal: 'lose_fat' });
    expect(smallWoman.targets.calories).toBe(1200);
    expect(smallWoman.notes).toContain('calorie_floor');
  });

  it('does not apply the floor when the goal is not fat loss', () => {
    const result = computeTargets({ sex: 'female', age: 70, heightCm: 145, weightKg: 40, activityLevel: 'sedentary', goal: 'maintain' });
    expect(result.notes).not.toContain('calorie_floor');
    expect(result.targets.calories).toBeLessThan(1200);
  });

  it('rounds to friendly steps', () => {
    for (const weightKg of [52.3, 67.7, 80.5, 99.9, 121.1]) {
      const { targets } = computeTargets({ ...base, weightKg });
      expect(targets.calories % 10).toBe(0);
      expect(targets.proteinG % 5).toBe(0);
      expect(targets.fatG % 5).toBe(0);
      expect(targets.carbsG % 5).toBe(0);
      expect(targets.waterMl % 50).toBe(0);
    }
  });

  it('produces macros that add up to the calories within the mismatch tolerance', () => {
    for (const goal of ['lose_fat', 'maintain', 'gain_muscle'] as const) {
      for (const weightKg of [48, 62.5, 80, 105, 140]) {
        const { targets } = computeTargets({ ...base, weightKg, goal });
        expect(Math.abs(macroCalories(targets) - targets.calories)).toBeLessThanOrEqual(MACRO_MISMATCH_KCAL);
      }
    }
  });

  it('never produces negative macros', () => {
    const { targets } = computeTargets({ sex: 'male', age: 70, heightCm: 150, weightKg: 250, activityLevel: 'sedentary', goal: 'lose_fat' });
    expect(targets.carbsG).toBeGreaterThanOrEqual(0);
  });
});

describe('macroCalories', () => {
  it('uses 4 kcal per gram of protein and carbs and 9 per gram of fat', () => {
    expect(macroCalories({ proteinG: 160, carbsG: 280, fatG: 65 })).toBe(160 * 4 + 280 * 4 + 65 * 9);
    expect(macroCalories({ proteinG: 0, carbsG: 0, fatG: 0 })).toBe(0);
  });
});

describe('targetsDrifted', () => {
  const saved: Targets = { calories: 2350, proteinG: 160, carbsG: 280, fatG: 65, waterMl: 2800 };

  it('ignores small differences', () => {
    expect(targetsDrifted(saved, saved)).toBe(false);
    expect(targetsDrifted(saved, { ...saved, calories: 2400, proteinG: 165, waterMl: 2900 })).toBe(false);
  });

  it('flags a difference of 100 kcal, 10 g protein or 250 ml water', () => {
    expect(targetsDrifted(saved, { ...saved, calories: 2450 })).toBe(true);
    expect(targetsDrifted(saved, { ...saved, calories: 2250 })).toBe(true);
    expect(targetsDrifted(saved, { ...saved, proteinG: 170 })).toBe(true);
    expect(targetsDrifted(saved, { ...saved, waterMl: 3050 })).toBe(true);
  });

  it('does not look at carbs or fat on their own', () => {
    expect(targetsDrifted(saved, { ...saved, carbsG: 400, fatG: 100 })).toBe(false);
  });
});

describe('targetsForProfile', () => {
  it('computes the age from the birth date at the given moment', () => {
    const profile = {
      sex: 'male' as const,
      birthDate: '1996-06-15',
      heightCm: 180,
      activityLevel: 'moderate' as const,
      goal: 'lose_fat' as const,
    };
    // 30 years old on 2026-12-09, and still 30 the day before the 31st birthday
    const thirty = targetsForProfile(profile, 80, new Date(2026, 11, 9));
    expect(thirty.targets).toEqual({ calories: 2350, proteinG: 160, carbsG: 280, fatG: 65, waterMl: 2800 });
    const sameYearBeforeBirthday = targetsForProfile(profile, 80, new Date(2026, 5, 14));
    expect(sameYearBeforeBirthday.bmr).toBe(computeTargets({ ...base, age: 29 }).bmr);
    const afterBirthday = targetsForProfile(profile, 80, new Date(2026, 5, 15));
    expect(afterBirthday.bmr).toBe(1780);
  });
});
