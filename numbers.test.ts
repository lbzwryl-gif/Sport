import { describe, expect, it } from 'vitest';
import { clamp, parseDecimal, round1, roundTo } from '../src/domain/numbers';
import { progressRatio, sum } from '../src/domain/progress';
import { weightDeltaTone } from '../src/domain/weight';

describe('parseDecimal', () => {
  it('reads integers and decimals with a dot or a comma', () => {
    expect(parseDecimal('80')).toBe(80);
    expect(parseDecimal('80.5')).toBe(80.5);
    expect(parseDecimal('80,5')).toBe(80.5);
    expect(parseDecimal('  7 ')).toBe(7);
    expect(parseDecimal('0.25')).toBe(0.25);
  });

  it('returns NaN for anything else', () => {
    for (const raw of ['', ' ', 'abc', '8a', '-1', '+1', '1e2', '1,000.5', '1..2', '٨٠']) {
      expect(Number.isNaN(parseDecimal(raw))).toBe(true);
    }
  });
});

describe('rounding helpers', () => {
  it('roundTo rounds to the nearest step', () => {
    expect(roundTo(2345.15, 10)).toBe(2350);
    expect(roundTo(2344.9, 10)).toBe(2340);
    expect(roundTo(87.5, 5)).toBe(90);
    expect(roundTo(0, 5)).toBe(0);
  });

  it('round1 gives one decimal place without floating-point noise', () => {
    expect(round1(80.1 + 0.2)).toBe(80.3);
    expect(round1(79.44)).toBe(79.4);
    expect(round1(79.46)).toBe(79.5);
    expect(round1(80)).toBe(80);
  });

  it('clamp keeps a value inside the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
  });
});

describe('progress helpers', () => {
  it('sum adds numbers and gives 0 for none', () => {
    expect(sum([250, 500, 1000])).toBe(1750);
    expect(sum([])).toBe(0);
  });

  it('progressRatio is the share of the target, from 0 to 1', () => {
    expect(progressRatio(1400, 2800)).toBe(0.5);
    expect(progressRatio(2800, 2800)).toBe(1);
    expect(progressRatio(3500, 2800)).toBe(1);
  });

  it('progressRatio is 0 when there is no value or no usable target', () => {
    expect(progressRatio(0, 2800)).toBe(0);
    expect(progressRatio(-5, 2800)).toBe(0);
    expect(progressRatio(500, 0)).toBe(0);
    expect(progressRatio(500, -10)).toBe(0);
    expect(progressRatio(500, Number.NaN)).toBe(0);
  });
});

describe('weightDeltaTone', () => {
  it('marks a move toward the goal', () => {
    expect(weightDeltaTone('lose_fat', -0.4)).toBe('toward');
    expect(weightDeltaTone('gain_muscle', 0.4)).toBe('toward');
  });

  it('never flags a move away from the goal', () => {
    expect(weightDeltaTone('lose_fat', 0.8)).toBe('neutral');
    expect(weightDeltaTone('gain_muscle', -0.8)).toBe('neutral');
  });

  it('treats no change, and any change when maintaining, as neutral', () => {
    expect(weightDeltaTone('lose_fat', 0)).toBe('neutral');
    expect(weightDeltaTone('gain_muscle', 0)).toBe('neutral');
    expect(weightDeltaTone('maintain', -1)).toBe('neutral');
    expect(weightDeltaTone('maintain', 1)).toBe('neutral');
  });
});
