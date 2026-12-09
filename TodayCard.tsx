import { Icon } from '../../design/icons';
import { Button, Meter, Note, Num, Panel } from '../../design/ui';
import { sum } from '../../domain/progress';
import type { DailyGoals, WaterLog } from '../../domain/types';
import { formatKcal, formatMl, formatNumber } from '../../i18n/format';
import { he } from '../../i18n/he';

/** Quick-add amounts for water, in ml. */
export const WATER_STEPS = [250, 500, 1000] as const;

interface MeterBlockProps {
  label: string;
  /** The reading shown at the end of the heading row. */
  readout: string;
  value: number;
  target: number;
  /** There is no data to show against the target yet. */
  muted?: boolean;
}

function MeterBlock({ label, readout, value, target, muted }: MeterBlockProps) {
  return (
    <div className="meter-block">
      <div className="meter-block__head">
        <span className="meter-block__label">{label}</span>
        <span className="meter-block__readout">{readout}</span>
      </div>
      <Meter value={value} target={target} label={label} valueText={readout} muted={muted} />
    </div>
  );
}

interface Props {
  goals: DailyGoals | undefined;
  /** Today's water entries that have not been undone. */
  waterLogs: readonly WaterLog[];
  busy: boolean;
  onAddWater: (ml: number) => void;
  onUndoLast: () => void;
}

/**
 * Calories, protein and water against today's targets. Only water can be logged in this phase, so
 * calories and protein show their target on an empty track and say that meals come later: a
 * "0 eaten" would claim a measurement that nobody made.
 */
export function TodayCard({ goals, waterLogs, busy, onAddWater, onUndoLast }: Props) {
  if (!goals) {
    return (
      <Panel>
        <Note>{he.home.today.noTargets}</Note>
      </Panel>
    );
  }

  const total = sum(waterLogs.map((log) => log.amountMl));
  const reached = total >= goals.waterMl;
  const waterReadout = he.home.today.of(formatNumber(total), formatMl(goals.waterMl));

  return (
    <Panel>
      <MeterBlock
        label={he.home.today.calories}
        readout={he.home.today.target(formatKcal(goals.calories))}
        value={0}
        target={goals.calories}
        muted
      />
      <MeterBlock
        label={he.home.today.protein}
        readout={he.home.today.target(`${formatNumber(goals.proteinG)} ${he.units.g}`)}
        value={0}
        target={goals.proteinG}
        muted
      />
      <div className="today__meals">
        <Note>{he.home.today.mealsSoon}</Note>
      </div>

      <div className="water">
        <MeterBlock
          label={he.home.today.water}
          readout={waterReadout}
          value={total}
          target={goals.waterMl}
        />
        <p className="water__status" data-reached={reached || undefined}>
          {reached ? (
            <>
              <Icon name="check" size={16} className="water__status-icon" />
              {he.home.today.goalReached}
            </>
          ) : (
            he.home.today.remaining(formatMl(goals.waterMl - total))
          )}
        </p>

        <div className="water__chips">
          {WATER_STEPS.map((ml) => (
            <button
              key={ml}
              type="button"
              className="chip"
              disabled={busy}
              aria-label={he.home.today.add(formatNumber(ml))}
              onClick={() => onAddWater(ml)}
            >
              <Num>+{formatNumber(ml)}</Num>
            </button>
          ))}
        </div>

        {waterLogs.length > 0 ? (
          <div className="water__undo">
            <Button size="sm" variant="ghost" icon="undo" disabled={busy} onClick={onUndoLast}>
              {he.home.today.undoLast}
            </Button>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
