import { Button } from '../design/ui';
import { Icon } from '../design/icons';
import { Wordmark } from '../design/Logo';
import type { ErrorKind } from '../core/errors';
import { he } from '../i18n/he';
import './shell.css';

/** Shown while the first read of the device storage finishes. Matches the boot screen in index.html. */
export function Splash() {
  return (
    <div className="splash" role="status" aria-label={he.brand.splash}>
      <Wordmark />
    </div>
  );
}

/** Shown inside the shell while a lazily loaded screen arrives. */
export function RouteFallback() {
  return <div className="route-fallback" role="status" aria-label={he.common.loading} />;
}

/** The app cannot read or write its own storage: explain why and what to do. */
export function StorageErrorScreen({ kind, onRetry }: { kind: ErrorKind; onRetry: () => void }) {
  const unavailable = kind === 'storage_unavailable';
  const title = unavailable ? he.errors.storageUnavailableTitle : he.errors.loadFailed;
  const text = unavailable
    ? he.errors.storageUnavailableText
    : kind === 'storage_full'
      ? he.errors.storageFull
      : he.errors.unknown;
  return (
    <div className="fatal" role="alert">
      <span className="fatal__icon">
        <Icon name={unavailable ? 'lock' : 'info'} size={28} />
      </span>
      <h1 className="fatal__title">{title}</h1>
      <p className="fatal__text">{text}</p>
      <Button variant="primary" icon="refresh" onClick={onRetry}>
        {he.common.retry}
      </Button>
    </div>
  );
}
