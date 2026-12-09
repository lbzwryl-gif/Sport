import { subscribe, type Topic } from '../src/core/events';
import type { ParsedProfileInput } from '../src/domain/validation';

/** 12:00 local on Wednesday 9 December 2026. */
export const NOW = new Date(2026, 11, 9, 12, 0, 0);

/** A moment `minutes` after NOW. */
export const minutesAfter = (minutes: number, from: Date = NOW): Date => new Date(from.getTime() + minutes * 60_000);

/** A moment on a given local day (month is 1-12). */
export const on = (year: number, month: number, day: number, hour = 12, minute = 0): Date =>
  new Date(year, month - 1, day, hour, minute, 0);

/**
 * A valid onboarding result. For this person on NOW the formulas suggest exactly these targets,
 * so the saved targets count as "auto".
 */
export function onboardingInput(overrides: Partial<ParsedProfileInput> = {}): ParsedProfileInput {
  return {
    displayName: 'דני',
    sex: 'male',
    birthDate: '1996-06-15',
    heightCm: 180,
    goal: 'lose_fat',
    activityLevel: 'moderate',
    trainingDays: 4,
    weightKg: 80,
    targets: { calories: 2350, proteinG: 160, carbsG: 280, fatG: 65, waterMl: 2800 },
    ...overrides,
  };
}

/** Counts how many times each topic was announced, until `stop` is called. */
export function watchTopics(...topics: Topic[]): { count: (topic: Topic) => number; stop: () => void } {
  const counts = new Map<Topic, number>();
  const unsubscribe = topics.map((topic) =>
    subscribe([topic], () => {
      counts.set(topic, (counts.get(topic) ?? 0) + 1);
    }),
  );
  return {
    count: (topic) => counts.get(topic) ?? 0,
    stop: () => {
      for (const off of unsubscribe) off();
    },
  };
}
