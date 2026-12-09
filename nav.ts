import type { IconName } from '../design/icons';
import { he } from '../i18n/he';

export type NavKey = 'home' | 'body' | 'workout' | 'nutrition' | 'scans' | 'ai' | 'progress';

export interface NavItem {
  key: NavKey;
  path: string;
  icon: IconName;
  label: string;
}

/** The seven tabs, in the order of the product spec. In a right-to-left layout the first sits at the right edge. */
export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'home', path: '/', icon: 'home', label: he.nav.home },
  { key: 'body', path: '/body', icon: 'body', label: he.nav.body },
  { key: 'workout', path: '/workout', icon: 'dumbbell', label: he.nav.workout },
  { key: 'nutrition', path: '/nutrition', icon: 'nutrition', label: he.nav.nutrition },
  { key: 'scans', path: '/scans', icon: 'scan', label: he.nav.scans },
  { key: 'ai', path: '/ai-lab', icon: 'sparkles', label: he.nav.ai },
  { key: 'progress', path: '/progress', icon: 'trend', label: he.nav.progress },
];

export function isActivePath(itemPath: string, pathname: string): boolean {
  if (itemPath === '/') return pathname === '/';
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
}
