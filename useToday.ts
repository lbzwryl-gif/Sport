import { useEffect, useState } from 'react';
import { toDayKey } from '../domain/dates';

/** The current local day (YYYY-MM-DD). Updates when the app is left open past midnight. */
export function useToday(): string {
  const [day, setDay] = useState(() => toDayKey());
  useEffect(() => {
    const update = () => setDay(toDayKey());
    document.addEventListener('visibilitychange', update);
    const timer = window.setInterval(update, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', update);
      window.clearInterval(timer);
    };
  }, []);
  return day;
}
