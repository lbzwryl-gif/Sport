import { Icon } from '../../design/icons';
import { Button, Note, Num, Panel, Sparkline, type SparkPoint } from '../../design/ui';
import { daysBetween, toDayKey } from '../../domain/dates';
import { round1 } from '../../domain/numbers';
import type { BodyMeasurement, Goal } from '../../domain/types';
import { weightDeltaTone } from '../../domain/weight';
import { formatKg, formatNumber, formatShortDate, formatSigned, relativeDays } from '../../i18n/format';
import { he } from '../../i18n/he';

const TREND_POINTS = 10;

interface Props {
  /** Saved weights, oldest first. */
  weights: readonly BodyMeasurement[];
  goal: Goal;
  today: string;
  onUpdate: () => void;
}

/**
 * The one hero surface of the Home screen: the latest weight, how it changed since the previous
 * weigh-in, and the recent trend. The change is only shown in emerald when it moves toward the
 * person's goal; a move away is never flagged, because weight fluctuates from day to day.
 */
export function WeightCard({ weights, goal, today, onUpdate }: Props) {
  const latest = weights[weights.length - 1];
  const previous = weights[weights.length - 2];

  if (!latest) {
    return (
      <Panel hero>
        <h2 className="weight-card__title">{he.home.weight.title}</h2>
        <div className="weight-card__empty">
          <Note>{he.home.weight.trendEmpty}</Note>
        </div>
        <div className="weight-card__actions">
          <Button size="sm" icon="scale" onClick={onUpdate}>
            {he.home.weight.update}
          </Button>
        </div>
      </Panel>
    );
  }

  const when = relativeDays(daysBetween(toDayKey(new Date(latest.measuredAt)), today));
  const delta = previous ? round1(latest.value - previous.value) : null;
  const tone = delta === null ? 'neutral' : weightDeltaTone(goal, delta);

  const points: SparkPoint[] = weights.slice(-TREND_POINTS).map((m) => ({
    at: new Date(m.measuredAt).getTime(),
    value: m.value,
    dateText: formatShortDate(new Date(m.measuredAt)),
    valueText: formatKg(m.value),
  }));

  return (
    <Panel hero className="weight-card">
      <div className="weight-card__head">
        <h2 className="weight-card__title">{he.home.weight.title}</h2>
        <span className="weight-card__when">{he.home.weight.measured(when)}</span>
      </div>

      <p className="weight-card__value">
        <span className="hero-num num">{formatNumber(latest.value, 1)}</span>
        <span className="weight-card__unit">{he.units.kg}</span>
      </p>

      {delta !== null && previous ? (
        <p className="delta" data-tone={tone}>
          {delta !== 0 ? (
            <Icon name={delta > 0 ? 'arrowUp' : 'arrowDown'} size={16} className="delta__icon" />
          ) : null}
          <span>
            <Num>{formatSigned(delta)}</Num> {he.units.kg}
          </span>
          <span className="delta__since">{he.home.weight.deltaSince(formatShortDate(new Date(previous.measuredAt)))}</span>
        </p>
      ) : null}

      {points.length >= 2 ? (
        <>
          <Sparkline
            points={points}
            caption={he.home.weight.historyCaption}
            dateHeading={he.home.weight.colDate}
            valueHeading={he.home.weight.colWeight}
          />
          <p className="weight-card__trend">{he.home.weight.trend(points.length)}</p>
        </>
      ) : (
        <div className="weight-card__empty">
          <Note>{he.home.weight.trendEmpty}</Note>
        </div>
      )}

      <div className="weight-card__actions">
        <Button size="sm" icon="scale" onClick={onUpdate}>
          {he.home.weight.update}
        </Button>
      </div>
    </Panel>
  );
}
