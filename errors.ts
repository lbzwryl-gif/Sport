import { StorageUnavailableError } from './db';

export type ErrorKind = 'storage_full' | 'storage_unavailable' | 'unknown';

/** Language-neutral reason for a failure; the UI turns it into a Hebrew message. */
export function classifyError(error: unknown): ErrorKind {
  if (error instanceof StorageUnavailableError) return 'storage_unavailable';
  if (error instanceof Error && error.name === 'QuotaExceededError') return 'storage_full';
  return 'unknown';
}
