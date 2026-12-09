import { useEffect, useState } from 'react';
import { Icon } from '../design/icons';
import { he } from '../i18n/he';
import './pwa.css';

/** A small reminder that the app works without a connection and where the data is. */
export function OfflinePill() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  if (online) return null;
  return (
    <div className="offline-pill" role="status">
      <Icon name="offline" size={16} />
      <span>{he.pwa.offline}</span>
    </div>
  );
}
