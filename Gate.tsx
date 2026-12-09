import { classifyError } from '../core/errors';
import { profileRepo } from '../core/repositories';
import { useLiveData } from '../core/useLiveData';
import { Onboarding } from '../features/onboarding/Onboarding';
import { AppShell } from './AppShell';
import { Splash, StorageErrorScreen } from './screens';

/**
 * Decides what the person sees: the splash while storage is read, an explanation if storage is
 * unusable, onboarding until a profile exists, and the app after that. Because the profile is
 * read live, finishing onboarding or deleting all data switches screens by itself.
 */
export function Gate() {
  const profile = useLiveData(() => profileRepo.get(), ['profile']);

  if (profile.loading) return <Splash />;
  if (profile.error && !profile.data) {
    return <StorageErrorScreen kind={classifyError(profile.error)} onRetry={profile.reload} />;
  }
  if (!profile.data || profile.data.onboardingCompletedAt === null) return <Onboarding />;
  return <AppShell />;
}
