import { useId, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../icons';

/** A number (or signed value) that keeps its own left-to-right direction inside Hebrew text. */
export function Num({ children }: { children: ReactNode }) {
  return <span className="num">{children}</span>;
}

/** Children in a column with an even gap (a spacing token such as `var(--s-4)`). */
export function Stack({ gap = 'var(--s-4)', children }: { gap?: string; children: ReactNode }) {
  return (
    <div className="stack" style={{ '--gap': gap } as CSSProperties}>
      {children}
    </div>
  );
}

interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  hero?: boolean;
  pad?: boolean;
}

/** A flat graphite surface with a hairline edge. `hero` is the single larger surface of a screen. */
export function Panel({ hero, pad = true, className, children, ...rest }: PanelProps) {
  return (
    <div className={cx('panel', hero ? 'panel--hero' : pad && 'panel--pad', className)} {...rest}>
      {children}
    </div>
  );
}

interface SectionProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}

export function Section({ title, subtitle, action, children }: SectionProps) {
  const titleId = useId();
  return (
    <section className="section" aria-labelledby={titleId}>
      <div className="section__head">
        <div>
          <h2 className="section__title" id={titleId}>
            {title}
          </h2>
          {subtitle ? <p className="section__sub">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return <div className="rows">{children}</div>;
}

interface RowProps {
  icon?: IconName;
  accent?: boolean;
  title: ReactNode;
  sub?: ReactNode;
  end?: ReactNode;
  /** Makes the whole row a button. */
  onClick?: () => void;
  chevron?: boolean;
}

export function Row({ icon, accent, title, sub, end, onClick, chevron }: RowProps) {
  const content = (
    <>
      {icon ? (
        <span className={cx('row__icon', accent && 'row__icon--accent')}>
          <Icon name={icon} size={20} />
        </span>
      ) : null}
      <span className="row__main">
        <span className="row__title" style={{ display: 'block' }}>
          {title}
        </span>
        {sub ? (
          <span className="row__sub" style={{ display: 'block' }}>
            {sub}
          </span>
        ) : null}
      </span>
      {end || chevron ? (
        <span className="row__end">
          {end}
          {chevron ? <Icon name="chevronEnd" size={18} className="mirror-rtl" /> : null}
        </span>
      ) : null}
    </>
  );
  return onClick ? (
    <button type="button" className="row row--button" onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="row">{content}</div>
  );
}
