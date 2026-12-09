import { Link } from 'react-router';
import { Icon, type IconName } from '../../design/icons';
import { Note, Panel } from '../../design/ui';
import { he } from '../../i18n/he';
import '../../app/shell.css';

export type SectionKey = 'body' | 'workout' | 'nutrition' | 'scans' | 'ai' | 'progress';

const ICONS: Record<SectionKey, IconName> = {
  body: 'body',
  workout: 'dumbbell',
  nutrition: 'nutrition',
  scans: 'scan',
  ai: 'sparkles',
  progress: 'trend',
};

/**
 * The six tabs that are built in later phases. Each says plainly that it is not ready, which
 * phase brings it, and what will be in it. Nothing here pretends to be data.
 */
export function SectionPreview({ section }: { section: SectionKey }) {
  const copy = he.sections[section];
  return (
    <div className="screen">
      <header>
        <h1 className="screen-title">{copy.title}</h1>
        <p className="screen-sub">{copy.tagline}</p>
      </header>

      <div className="preview">
        <Panel hero>
          <span className="preview__icon">
            <Icon name={ICONS[section]} size={28} />
          </span>
          <span className="tag tag--accent">{he.sections.badge(copy.phase)}</span>
          <h2 className="preview__heading">{he.sections.heading}</h2>
          <p className="preview__sub">{he.sections.sub}</p>

          <h3 className="section__title preview__list-title" style={{ marginTop: 'var(--s-6)' }}>
            {he.sections.whatsComing}
          </h3>
          <ul className="preview__list">
            {copy.items.map((item) => (
              <li className="preview__item" key={item}>
                <span className="preview__bullet" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="preview__foot">
          {copy.note ? <Note>{copy.note}</Note> : null}
          <Link to="/" className="btn btn--secondary btn--full">
            {he.common.backHome}
          </Link>
        </div>
      </div>
    </div>
  );
}
