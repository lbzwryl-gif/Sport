import { useEffect, useState, type CSSProperties } from 'react';
import { progressRatio } from '../../domain/progress';

/**
 * Time reads right to left in a Hebrew interface: the oldest point is at the right edge and the
 * newest at the left. Set to false to flip every chart to left-to-right.
 */
export const TIME_AXIS_RTL = true;

/** False on the first paint, true two frames later, so a meter can grow once when it appears. */
function useRevealed(): boolean {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setRevealed(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);
  return revealed;
}

interface MeterProps {
  value: number;
  target: number;
  /** What is measured, for assistive technology (for example "מים"). */
  label: string;
  /** The reading in words (for example "1,250 מתוך 2,800 מ״ל"). */
  valueText: string;
  /** Draw only the empty track: there is no data to show against the target yet. */
  muted?: boolean;
}

/**
 * A single ratio against a limit. The fill carries the value and its luminous head marks "now";
 * the track is the same emerald, dimmed. Nothing here is colored by good or bad: being below a
 * daily target is not an error.
 */
export function Meter({ value, target, label, valueText, muted }: MeterProps) {
  const ratio = muted ? 0 : progressRatio(value, target);
  const revealed = useRevealed();
  const shown = revealed ? ratio : 0;
  return (
    <div
      className="meter"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(target, 0)}
      aria-valuenow={Math.min(Math.max(value, 0), Math.max(target, 0))}
      aria-valuetext={valueText}
      data-empty={shown === 0 ? 'true' : undefined}
      data-muted={muted ? 'true' : undefined}
      style={{ '--p': shown } as CSSProperties}
    >
      <div className="meter__fill" />
    </div>
  );
}

export interface SparkPoint {
  /** Timestamp in ms. */
  at: number;
  value: number;
  /** Already formatted, for the table read by assistive technology. */
  dateText: string;
  valueText: string;
}

interface SparklineProps {
  points: readonly SparkPoint[];
  caption: string;
  dateHeading: string;
  valueHeading: string;
  /** The vertical range is never tighter than this, so tiny changes do not look dramatic. */
  minSpan?: number;
}

const BOX = 100;
const PAD_Y = 16;

function place(points: readonly SparkPoint[], minSpan: number): Array<{ x: number; y: number }> {
  const times = points.map((p) => p.at);
  const values = points.map((p) => p.value);
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  let vMin = Math.min(...values);
  let vMax = Math.max(...values);
  if (vMax - vMin < minSpan) {
    const middle = (vMax + vMin) / 2;
    vMin = middle - minSpan / 2;
    vMax = middle + minSpan / 2;
  }
  return points.map((p) => {
    const t = tMax === tMin ? 0.5 : (p.at - tMin) / (tMax - tMin);
    return {
      x: (TIME_AXIS_RTL ? 1 - t : t) * BOX,
      y: PAD_Y + (1 - (p.value - vMin) / (vMax - vMin)) * (BOX - 2 * PAD_Y),
    };
  });
}

const path = (coords: Array<{ x: number; y: number }>): string =>
  coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(2)},${c.y.toFixed(2)}`).join(' ');

/**
 * History in gray, the present in emerald: the line is gray, the last segment and the end dot
 * are emerald. Needs at least two points. Every value is also available as a table for
 * assistive technology.
 */
export function Sparkline({ points, caption, dateHeading, valueHeading, minSpan = 1 }: SparklineProps) {
  if (points.length < 2) return null;
  const coords = place(points, minSpan);
  const last = coords[coords.length - 1];
  const beforeLast = coords[coords.length - 2];
  if (!last || !beforeLast) return null;

  return (
    <figure className="spark" aria-label={caption}>
      <svg className="spark__svg" viewBox={`0 0 ${BOX} ${BOX}`} preserveAspectRatio="none" aria-hidden="true">
        <line className="spark__base" x1="0" y1={BOX} x2={BOX} y2={BOX} />
        <path className="spark__line" d={path(coords)} />
        <path className="spark__line spark__line--now" d={path([beforeLast, last])} />
      </svg>
      <span className="spark__dot" style={{ left: `${last.x}%`, top: `${last.y}%` }} aria-hidden="true" />
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{dateHeading}</th>
            <th scope="col">{valueHeading}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.at}>
              <td>{p.dateText}</td>
              <td>{p.valueText}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
