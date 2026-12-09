import { Sheet } from '../design/ui';
import { he } from '../i18n/he';
import { isIos, isStandalone } from './install';
import './pwa.css';

/** Steps for adding the app to the iPhone Home Screen. iOS offers no install button to a web page. */
export function InstallGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const g = he.installGuide;
  const installed = isStandalone();
  return (
    <Sheet open={open} onClose={onClose} title={g.title}>
      {installed ? (
        <p className="install-guide__lead">{g.alreadyInstalled}</p>
      ) : (
        <>
          {isIos() ? null : <p className="install-guide__lead">{g.notIos}</p>}
          <ol className="steps">
            {g.steps.map((step, index) => (
              <li className="steps__item" key={step.title}>
                <span className="steps__n num" aria-hidden="true">
                  {index + 1}
                </span>
                <div>
                  <p className="steps__title">{step.title}</p>
                  <p className="steps__text">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="install-guide__note">{g.note}</p>
        </>
      )}
    </Sheet>
  );
}
