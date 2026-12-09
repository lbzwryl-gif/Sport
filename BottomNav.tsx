import { Link, useLocation } from 'react-router';
import { Icon } from '../design/icons';
import { he } from '../i18n/he';
import { isActivePath, NAV_ITEMS } from './nav';

/** Tapping the tab you are already on scrolls its screen back to the top, as in native apps. */
function scrollToTop(): void {
  document.querySelector('[data-scroll-root]')?.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * A floating glass pill with the seven tabs. Only the current tab shows its name; the others are
 * icons, and keep their names for assistive technology.
 */
export function BottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="bottom-nav" aria-label={he.nav.label}>
      <ul className="bottom-nav__list">
        {NAV_ITEMS.map((item) => {
          const active = isActivePath(item.path, pathname);
          return (
            <li className="bottom-nav__cell" key={item.key} data-active={active || undefined}>
              <Link
                to={item.path}
                className="nav-item"
                aria-current={active ? 'page' : undefined}
                onClick={active ? scrollToTop : undefined}
              >
                <Icon name={item.icon} size={22} />
                <span className={active ? 'nav-item__label' : 'sr-only'}>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
