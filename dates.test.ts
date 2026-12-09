import { describe, expect, it } from 'vitest';
import {
  addDays,
  ageFromBirthDate,
  daysBetween,
  isValidDayKey,
  pad2,
  parseDayKey,
  toDayKey,
  weekDays,
} from '../src/domain/dates';

// All dates here are built from local-time parts, so these tests give the same result in every
// time zone. The ranges below deliberately cross the daylight-saving changes of Israel (Mar 27 and
// Oct 25 2026), Europe (Mar 29, Oct 25) and the US (Mar 8, Nov 1).

describe('toDayKey / parseDayKey', () => {
  it('formats the local calendar day with zero padding', () => {
    expect(toDayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toDayKey(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
    expect(pad2(7)).toBe('07');
  });

  it('uses the local day, not the UTC day', () => {
    // 00:30 local is a different UTC day in any zone east of UTC; the key must still be the local day.
    expect(toDayKey(new Date(2026, 5, 10, 0, 30))).toBe('2026-06-10');
    expect(toDayKey(new Date(2026, 5, 10, 23, 30))).toBe('2026-06-10');
  });

  it('round-trips', () => {
    for (const key of ['2026-01-01', '2026-02-28', '2028-02-29', '2026-12-31']) {
      expect(toDayKey(parseDayKey(key))).toBe(key);
    }
    const midnight = parseDayKey('2026-12-09');
    expect([midnight.getHours(), midnight.getMinutes()]).toEqual([0, 0]);
  });
});

describe('isValidDayKey', () => {
  it('accepts real dates', () => {
    expect(isValidDayKey('2026-12-09')).toBe(true);
    expect(isValidDayKey('2028-02-29')).toBe(true);
  });

  it('rejects impossible dates and other shapes', () => {
    for (const key of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-1', '26-01-01', '', 'today']) {
      expect(isValidDayKey(key)).toBe(false);
    }
  });
});

describe('addDays', () => {
  it('moves across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-09', 0)).toBe('2026-12-09');
  });

  it('adds whole calendar days across daylight-saving changes', () => {
    expect(addDays('2026-03-26', 3)).toBe('2026-03-29');
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02');
  });
});

describe('daysBetween', () => {
  it('counts whole days, positive when the second day is later', () => {
    expect(daysBetween('2026-12-09', '2026-12-09')).toBe(0);
    expect(daysBetween('2026-12-09', '2026-12-10')).toBe(1);
    expect(daysBetween('2026-12-10', '2026-12-09')).toBe(-1);
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365);
    expect(daysBetween('2028-01-01', '2029-01-01')).toBe(366);
  });

  it('is not thrown off by a 23- or 25-hour day', () => {
    expect(daysBetween('2026-03-01', '2026-04-05')).toBe(35);
    expect(daysBetween('2026-10-20', '2026-11-05')).toBe(16);
    expect(daysBetween('2026-03-06', '2026-03-10')).toBe(4);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
  });
});

describe('weekDays', () => {
  it('returns the Sunday-first week that contains the day', () => {
    // 2026-12-09 is a Wednesday
    expect(weekDays('2026-12-09')).toEqual([
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
    ]);
  });

  it('starts on the day itself when it is a Sunday and ends on it when it is a Saturday', () => {
    expect(weekDays('2026-12-06')[0]).toBe('2026-12-06');
    expect(weekDays('2026-12-12')[6]).toBe('2026-12-12');
    expect(weekDays('2026-12-12')[0]).toBe('2026-12-06');
  });

  it('crosses a year boundary', () => {
    // 2027-01-01 is a Friday
    expect(weekDays('2027-01-01')[0]).toBe('2026-12-27');
    expect(weekDays('2027-01-01')[6]).toBe('2027-01-02');
  });
});

describe('ageFromBirthDate', () => {
  it('counts completed years', () => {
    const now = new Date(2026, 11, 9);
    expect(ageFromBirthDate('1996-06-15', now)).toBe(30);
    expect(ageFromBirthDate('1996-12-09', now)).toBe(30); // birthday today
    expect(ageFromBirthDate('1996-12-10', now)).toBe(29); // birthday tomorrow
    expect(ageFromBirthDate('1996-12-08', now)).toBe(30);
    expect(ageFromBirthDate('2026-12-09', now)).toBe(0);
  });

  it('handles a birthday on the 29th of February', () => {
    expect(ageFromBirthDate('2000-02-29', new Date(2026, 1, 28))).toBe(25);
    expect(ageFromBirthDate('2000-02-29', new Date(2026, 2, 1))).toBe(26);
    expect(ageFromBirthDate('2000-02-29', new Date(2028, 1, 29))).toBe(28);
  });
});
