import { BRAND } from '../i18n/brand';

/**
 * The mark: a head above a V-shaped torso, with one measuring line cut across the chest. The
 * same geometry is used for public/icon.svg and the app icons (see design-assets/).
 */
export function LogoMark({ size = 44 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="fb-logo-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#74f0cb" />
          <stop offset="1" stopColor="#138a67" />
        </linearGradient>
        <mask id="fb-logo-cut">
          <rect width="64" height="64" fill="#fff" />
          <path d="M17 38.5h30" stroke="#000" strokeWidth="2.6" strokeLinecap="round" />
        </mask>
      </defs>
      <circle cx="32" cy="13" r="6.6" fill="url(#fb-logo-gradient)" />
      <path
        d="M10.5 28.5c0-3 2.4-5.2 5.4-5.2h32.2c3 0 5.4 2.2 5.4 5.2 0 .8-.2 1.6-.5 2.4L43.6 53.6c-.8 2.4-3 3.9-5.5 3.9H25.9c-2.5 0-4.7-1.5-5.5-3.9L11 30.9c-.3-.8-.5-1.6-.5-2.4z"
        fill="url(#fb-logo-gradient)"
        mask="url(#fb-logo-cut)"
      />
    </svg>
  );
}

export function Wordmark() {
  return <span className="wordmark">{BRAND.name}</span>;
}
