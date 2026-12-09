import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { Wordmark } from '../../design/Logo';
import { Icon } from '../../design/icons';
import { Button, Note, Num, Panel, Row, Rows } from '../../design/ui';
import { daysBetween, toDayKey, weekDays } from '../../domain/dates';
import type { Achievement, BodyMeasurement } from '../../domain/types';
import { formatLongDate, formatNumber, greetingFor, relativeDays } from '../../i18n/format';
import { he } from '../../i18n/he';
import type { Recommendation } from './recommendations';

/** Greeting, date, and the way into the profile. */
export function HomeHeader({ name, now }: { name: string; now: Date }) {
  const initial = Array.from(name.trim())[0] ?? '';
  return (
    <header className="home-head">
      <div className="home-head__top">
        <Wordmark />
        <Link to="/profile" className="avatar" aria-label={he.home.profileLink}>
          {initial}
        </Link>
      </div>
      <p className="home-head__date">{formatLongDate(now)}</p>
      <h1 className="screen-title">{`${greetingFor(now.getHours())}, ${name}`}</h1>
    </header>
  );
}

/** Suggests installing on the Home Screen until the person dismisses it. */
export function InstallBanner({ onHow, onDismiss }: { onHow: () => void; onDismiss: () => void }) {
  return (
    <Panel className="install-banner">
      <div className="install-banner__head">
        <Icon name="phone" size={22} className="install-banner__icon" />
        <h2 className="install-banner__title">{he.home.install.title}</h2>
      </div>
      <p className="install-banner__text">{he.home.install.text}</p>
      <div className="cluster" style={{ '--gap': 'var(--s-2)' } as CSSProperties}>
        <Button size="sm" variant="secondary" onClick={onHow}>
          {he.home.install.how}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          {he.common.notNow}
        </Button>
      </div>
    </Panel>
  );
}

/** No workout engine yet: say so, and point to where it will live. */
export function WorkoutCard() {
  return (
    <Panel>
      <div className="empty">
        <span className="empty__icon">
          <Icon name="dumbbell" size={22} />
        </span>
        <div className="empty__main">
          <p className="empty__title">{he.home.workout.empty}</p>
          <p className="empty__hint">{he.home.workout.hint}</p>
        </div>
      </div>
      <Link to="/workout" className="link-btn">
        {he.home.workout.open}
        <Icon name="chevronEnd" size={16} className="mirror-rtl" />
      </Link>
    </Panel>
  );
}

/** The week, Sunday first. No workouts can be logged yet, so every day is empty and today is marked. */
export function WeekCard({ today }: { today: string }) {
  const days = weekDays(today);
  return (
    <Panel>
      <ol className="week" aria-hidden="true">
        {days.map((key, index) => (
          <li className="week__day" key={key} data-today={key === today || undefined}>
            <span className="week__dot" />
            <span className="week__name">{he.home.week.days[index]}</span>
          </li>
        ))}
      </ol>
      <p className="empty__title">{he.home.week.empty}</p>
      <p className="empty__hint">{he.home.week.hint}</p>
    </Panel>
  );
}

/** The latest saved weight. Body circumferences arrive in Phase 2, and the card says so. */
export function MeasurementsCard({ weight, today }: { weight: BodyMeasurement | undefined; today: string }) {
  return (
    <Panel pad={false}>
      <Rows>
        {weight ? (
          <Row
            icon="scale"
            title={he.home.measurements.weight}
            sub={relativeDays(daysBetween(toDayKey(new Date(weight.measuredAt)), today))}
            end={
              <>
                <Num>{formatNumber(weight.value, 1)}</Num>
                <span>{he.units.kg}</span>
              </>
            }
          />
        ) : null}
      </Rows>
      <div className="panel__foot">
        <Note>{he.home.measurements.more}</Note>
      </div>
    </Panel>
  );
}

/** The newest achievements, at most three. */
export function AchievementsCard({ achievements, today }: { achievements: readonly Achievement[]; today: string }) {
  if (achievements.length === 0) {
    return (
      <Panel>
        <Note icon="trophy">{he.home.achievements.empty}</Note>
      </Panel>
    );
  }
  return (
    <Panel pad={false}>
      <Rows>
        {achievements.slice(0, 3).map((achievement) => {
          const copy = he.home.achievements[achievement.code];
          return (
            <Row
              key={achievement.code}
              icon="trophy"
              accent
              title={copy.title}
              sub={copy.text}
              end={
                <span className="row__when">
                  {relativeDays(daysBetween(toDayKey(new Date(achievement.unlockedAt)), today))}
                </span>
              }
            />
          );
        })}
      </Rows>
    </Panel>
  );
}

function tipText(tip: Recommendation): string {
  switch (tip.kind) {
    case 'water_remaining':
      return he.home.tips.waterRemaining(formatNumber(tip.remainingMl));
    case 'weigh_in_due':
      return he.home.tips.weighInDue(tip.daysSince);
    case 'backup_due':
      return tip.daysSince === null ? he.home.tips.backupNever : he.home.tips.backupOld(tip.daysSince);
    case 'all_good':
      return he.home.tips.allGood;
  }
}

interface TipsProps {
  tips: readonly Recommendation[];
  onUpdateWeight: () => void;
  onOpenBackup: () => void;
}

/** Rule-based suggestions on the person's own data. The section subtitle says they are not AI. */
export function TipsCard({ tips, onUpdateWeight, onOpenBackup }: TipsProps) {
  return (
    <Panel pad={false}>
      <Rows>
        {tips.map((tip) => {
          const action =
            tip.kind === 'weigh_in_due'
              ? onUpdateWeight
              : tip.kind === 'backup_due'
                ? onOpenBackup
                : undefined;
          return (
            <Row
              key={tip.kind}
              icon={tip.kind === 'all_good' ? 'check' : 'bulb'}
              accent={tip.kind !== 'all_good'}
              title={<span className="tip__text">{tipText(tip)}</span>}
              sub={
                tip.kind === 'weigh_in_due' ? (
                  <span className="tip__action">{he.home.weight.update}</span>
                ) : tip.kind === 'backup_due' ? (
                  <span className="tip__action">{he.home.tips.toBackup}</span>
                ) : undefined
              }
              onClick={action}
              chevron={action !== undefined}
            />
          );
        })}
      </Rows>
    </Panel>
  );
}
