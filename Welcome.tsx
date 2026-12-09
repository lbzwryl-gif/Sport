import { useState } from 'react';
import { Icon, type IconName } from '../../design/icons';
import { LogoMark, Wordmark } from '../../design/Logo';
import { Button, Panel, Row, Rows } from '../../design/ui';
import { BRAND } from '../../i18n/brand';
import { he } from '../../i18n/he';
import { InstallGuide } from '../../pwa/InstallGuide';
import { shouldSuggestInstall } from '../../pwa/install';
import { RestoreFromFile } from '../restore';
import './onboarding.css';

const POINT_ICONS: readonly IconName[] = ['scale', 'shield', 'offline'];

/**
 * The first screen. It says what the app is, what it promises about data, and, on an iPhone
 * that has not installed it yet, that installing comes first because Safari and the installed
 * app keep their data apart.
 */
export function Welcome({ onStart }: { onStart: () => void }) {
  const [guideOpen, setGuideOpen] = useState(false);
  const w = he.onboarding.welcome;
  const lastLine = BRAND.taglineLines.length - 1;

  return (
    <div className="onb">
      <div className="onb__scroll">
        <div className="onb__inner">
          <header className="welcome__hero">
            <LogoMark size={64} />
            <Wordmark />
            <h1 className="lockup" aria-label={BRAND.taglineLines.join(' ')}>
              {BRAND.taglineLines.map((line, index) => (
                <span className="lockup__line" key={line} lang="en" data-last={index === lastLine || undefined}>
                  {line}
                </span>
              ))}
            </h1>
            <p className="welcome__tagline">{he.brand.tagline}</p>
          </header>

          <Panel pad={false}>
            <Rows>
              {w.points.map((point, index) => (
                <Row
                  key={point.title}
                  icon={POINT_ICONS[index]}
                  accent
                  title={point.title}
                  sub={point.text}
                />
              ))}
            </Rows>
          </Panel>

          {shouldSuggestInstall() ? (
            <Panel className="welcome__install">
              <div className="welcome__install-head">
                <Icon name="phone" size={22} className="welcome__install-icon" />
                <h2 className="welcome__install-title">{w.installTitle}</h2>
              </div>
              <p className="welcome__install-text">{w.installText}</p>
              <Button size="sm" variant="secondary" onClick={() => setGuideOpen(true)}>
                {w.installCta}
              </Button>
            </Panel>
          ) : null}

          <div className="welcome__restore">
            <RestoreFromFile replacesData={false} trigger="link" />
          </div>
        </div>
      </div>

      <footer className="onb__foot">
        <div className="onb__foot-inner">
          <Button variant="primary" full onClick={onStart}>
            {w.cta}
          </Button>
        </div>
      </footer>

      <InstallGuide open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
