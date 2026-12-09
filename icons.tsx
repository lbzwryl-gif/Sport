import type { ReactNode, SVGProps } from 'react';

/**
 * One consistent line-icon set (24px grid, 1.75px round strokes, currentColor).
 * Icons that point somewhere (chevronEnd, arrows in a row) are drawn for left-to-right and
 * flipped with the `mirror-rtl` class where direction matters.
 */
const PATHS = {
  home: (
    <>
      <path d="M4 11 12 4l8 7" />
      <path d="M6.2 9.6V19a1 1 0 0 0 1 1H10v-5.2h4V20h2.8a1 1 0 0 0 1-1V9.6" />
    </>
  ),
  body: (
    <>
      <circle cx="12" cy="4.8" r="2.3" />
      <path d="M5.8 9.4c0-.5.4-.9.9-.9h10.6c.5 0 .9.4.9.9L16.4 15H7.6z" />
      <path d="M9.6 15 9 20.5M14.4 15l.6 5.5" />
    </>
  ),
  dumbbell: <path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />,
  nutrition: (
    <>
      <path d="M12 7.6c-1.3-1.1-3.6-1.3-5.1.2-1.8 1.8-1.5 5.2.3 7.8 1.1 1.6 2.4 2.9 3.6 2.4.7-.3 1.2-.4 1.2-.4s.5.1 1.2.4c1.2.5 2.5-.8 3.6-2.4 1.8-2.6 2.1-6 .3-7.8-1.5-1.5-3.8-1.3-5.1-.2z" />
      <path d="M12 7.6c0-1.7.9-3.1 2.4-3.9" />
    </>
  ),
  scan: (
    <>
      <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
      <path d="M8 12h8" />
    </>
  ),
  sparkles: (
    <>
      <path d="M10 3.5 11.9 8.6 17 10.5 11.9 12.4 10 17.5 8.1 12.4 3 10.5 8.1 8.6z" />
      <path d="M18 14.5v5M15.5 17h5" />
    </>
  ),
  trend: (
    <>
      <path d="M4 17l5-5 3.5 3.5L20 8" />
      <path d="M15 8h5v5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 20c.7-3.6 3.5-5.5 7-5.5s6.3 1.9 7 5.5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  droplet: <path d="M12 3.5s6 6.2 6 10.5a6 6 0 0 1-12 0c0-4.3 6-10.5 6-10.5z" />,
  flame: (
    <path d="M12 21a6 6 0 0 0 6-6c0-3.4-2.4-5-3.5-7.5-.5 1.3-1.3 2.1-2.4 2.5.3-2.6-.6-4.9-2.6-6.5C9.6 7.4 6 10 6 15a6 6 0 0 0 6 6z" />
  ),
  bolt: <path d="M13 3 5.5 13.5H11L10 21l8.5-11H13z" />,
  scale: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
      <path d="M8.5 10.2a4.5 4.5 0 0 1 7 0" />
      <path d="M12 12.2l1.7-1.8" />
    </>
  ),
  ruler: (
    <>
      <path d="M3.5 15.5 15.5 3.5l5 5-12 12z" />
      <path d="M7.5 11.5l2 2M10.5 8.5l1.5 1.5M13.5 5.5l2 2" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
      <path d="M8 6H5v1.5A3 3 0 0 0 8 10.5M16 6h3v1.5a3 3 0 0 1-3 3" />
      <path d="M12 13v4M8.5 20h7M10 17h4" />
    </>
  ),
  bulb: (
    <>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3.5a5.5 5.5 0 0 0-3.2 10c.8.6 1.2 1.4 1.2 2.5h4c0-1.1.4-1.9 1.2-2.5A5.5 5.5 0 0 0 12 3.5z" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="3" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  share: (
    <>
      <path d="M12 15V4M8 7.5 12 4l4 3.5" />
      <path d="M6 11v7a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-7" />
    </>
  ),
  download: <path d="M12 4v11M8 11.5l4 3.5 4-3.5M5 19h14" />,
  trash: (
    <path d="M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.2a1 1 0 0 0 1 .8h6.4a1 1 0 0 0 1-.8L17 7M10 11v5M14 11v5" />
  ),
  shield: (
    <>
      <path d="M12 3.5l7 2.5v5.5c0 4.2-2.8 7.4-7 9-4.2-1.6-7-4.8-7-9V6z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2.5" />
      <path d="M11 18h2" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  chevronEnd: <path d="M9 6l6 6-6 6" />,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  edit: (
    <>
      <path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z" />
      <path d="M14 8l3 3" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.5 4.5L20 16" />
      <path d="M20 20v-4h-4" />
    </>
  ),
  offline: (
    <>
      <path d="M3 9.5a14 14 0 0 1 4.2-2.6M21 9.5a14 14 0 0 0-9-3.5" />
      <path d="M6.5 13a8 8 0 0 1 3-1.6M17.5 13a8 8 0 0 0-3.2-1.7" />
      <path d="M10 17a3 3 0 0 1 4 0" />
      <path d="M4 4l16 16" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.2" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  arrowUp: <path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" />,
  arrowDown: <path d="M12 5v14M6.5 13.5 12 19l5.5-5.5" />,
  undo: (
    <>
      <path d="M8.5 6 4 10.5 8.5 15" />
      <path d="M4.5 10.5H15a5 5 0 0 1 0 10h-3" />
    </>
  ),
  pulse: <path d="M3 12h4l2-5 4 10 2-5h6" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 24, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
