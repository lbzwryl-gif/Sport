import type { Profile, Targets } from '../../domain/types';
import { emptyDraft, targetsToFields, type ProfileDraft } from '../../domain/validation';

/** Form state for the personal-details sheet, from what is saved. */
export function draftFromProfile(profile: Profile): ProfileDraft {
  return {
    ...emptyDraft(),
    displayName: profile.displayName,
    sex: profile.sex,
    birthDate: profile.birthDate,
    heightCm: String(profile.heightCm),
    goal: profile.goal,
    activityLevel: profile.activityLevel,
    trainingDays: profile.trainingDaysPerWeek,
  };
}

/** Form state for the targets sheet, from the targets that apply today. */
export function draftFromTargets(targets: Targets | undefined): ProfileDraft {
  return { ...emptyDraft(), ...(targets ? targetsToFields(targets) : {}) };
}
