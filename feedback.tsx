import type { ReactNode } from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../icons';

export function Spinner() {
  return <span className="spinner" aria-hidden="true" />;
}

export function Skeleton({ height, className }: { height: number; className?: string }) {
  return <div className={cx('skeleton', className)} style={{ height }} aria-hidden="true" />;
}

/** A quiet explanatory line with a small icon: empty states, limits, honest labels. */
export function Note({ icon = 'info', children }: { icon?: IconName; children: ReactNode }) {
  return (
    <p className="note">
      <Icon name={icon} size={18} className="note__icon" />
      <span>{children}</span>
    </p>
  );
}
