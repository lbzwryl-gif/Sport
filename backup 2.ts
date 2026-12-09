import { MAX_BACKUP_BYTES, parseBackup, type BackupFile, type ParseResult } from '../domain/backup';
import { toDayKey } from '../domain/dates';
import { DB_VERSION, runTx } from './db';
import { achievementsRepo, goalsRepo, measurementsRepo, profileRepo, waterRepo } from './repositories';
import { recordBackup } from './services';

export type { BackupFile } from '../domain/backup';

export type SaveOutcome = 'shared' | 'downloaded' | 'cancelled';

export function backupFileName(now: Date): string {
  return `futurebody-backup-${toDayKey(now)}.json`;
}

export function createBackup(now: Date = new Date()): Promise<BackupFile> {
  return runTx(
    ['profile', 'body_measurements', 'daily_goals', 'water_logs', 'achievements'],
    'readonly',
    async (tx): Promise<BackupFile> => {
      const profile = await profileRepo.get(tx);
      const bodyMeasurements = await measurementsRepo.listAll(tx);
      const dailyGoals = await goalsRepo.list(tx);
      const waterLogs = await waterRepo.listAll(tx);
      const achievements = await achievementsRepo.list(tx);
      return {
        app: 'futurebody',
        schemaVersion: DB_VERSION,
        appVersion: __APP_VERSION__,
        exportedAt: now.toISOString(),
        data: { profile: profile ?? null, bodyMeasurements, dailyGoals, waterLogs, achievements },
      };
    },
  );
}

function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Opens the iPhone share sheet when it can carry a file, otherwise downloads the file. */
export async function saveBackupFile(backup: BackupFile): Promise<SaveOutcome> {
  const file = new File([JSON.stringify(backup, null, 2)], backupFileName(new Date(backup.exportedAt)), {
    type: 'application/json',
  });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'FUTUREBODY' });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // Sharing was refused (for example, the tap had expired): fall back to a download.
    }
  }
  downloadFile(file);
  return 'downloaded';
}

/** Builds the backup, hands it to the person, and remembers when that happened. */
export async function exportBackup(now: Date = new Date()): Promise<SaveOutcome> {
  const backup = await createBackup(now);
  const outcome = await saveBackupFile(backup);
  if (outcome !== 'cancelled') await recordBackup(now);
  return outcome;
}

/** Reads a file the person picked and checks it. Nothing is written: see `restoreBackup`. */
export async function readBackupFile(file: Blob): Promise<ParseResult> {
  if (file.size > MAX_BACKUP_BYTES) return { ok: false, error: 'too_large' };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { ok: false, error: 'unreadable' };
  }
  return parseBackup(text, DB_VERSION);
}
