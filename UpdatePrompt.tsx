import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button, useToast } from '../design/ui';
import { he } from '../i18n/he';
import './pwa.css';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Registers the service worker and lets the person decide when to update. iOS rarely restarts a
 * Home Screen app, so a new version is also looked for each time the app returns to the foreground.
 */
export function UpdatePrompt() {
  const toast = useToast();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const check = () => {
        registration.update().catch(() => undefined);
      };
      window.setInterval(check, HOUR_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });

  useEffect(() => {
    if (!offlineReady) return;
    toast.show({ message: he.pwa.offlineReady });
    setOfflineReady(false);
  }, [offlineReady, setOfflineReady, toast]);

  if (!needRefresh) return null;
  return (
    <div className="update-banner" role="alert">
      <span className="update-banner__text">{he.pwa.updateTitle}</span>
      <Button size="sm" variant="primary" onClick={() => void updateServiceWorker(true)}>
        {he.pwa.updateAction}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>
        {he.pwa.updateLater}
      </Button>
    </div>
  );
}
