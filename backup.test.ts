import { describe, expect, it } from 'vitest';
import { MAX_RECORDS_PER_LIST, isIsoTimestamp, parseBackup, type BackupFile, type ParseResult } from '../src/domain/backup';

// Local noon, so the day of the export is 9 December 2026 in every time zone.
const EXPORTED_AT = new Date(2026, 11, 9, 12, 0, 0).toISOString();
const EARLIER = '2026-12-01T08:00:00.000Z';
const LATER = '2026-12-08T07:30:00.000Z';

/** A backup as the app writes it: one weight that stands, one that was deleted, one water entry that was undone. */
function fixture(): BackupFile {
  return {
    app: 'futurebody',
    schemaVersion: 1,
    appVersion: '0.1.0',
    exportedAt: EXPORTED_AT,
    data: {
      profile: {
        id: 'me',
        displayName: 'דני',
        sex: 'male',
        birthDate: '1996-06-15',
        heightCm: 180,
        goal: 'lose_fat',
        activityLevel: 'moderate',
        trainingDaysPerWeek: 4,
        onboardingCompletedAt: EARLIER,
        createdAt: EARLIER,
        updatedAt: EARLIER,
      },
      bodyMeasurements: [
        {
          id: 'f3c1a1e0-5b0e-4d52-9d54-0a1c1a2b3c4d',
          type: 'weight',
          value: 80,
          unit: 'kg',
          measuredAt: EARLIER,
          source: 'onboarding',
          createdAt: EARLIER,
          updatedAt: EARLIER,
          deletedAt: null,
        },
        {
          id: 'm2',
          type: 'weight',
          value: 79.5,
          unit: 'kg',
          measuredAt: LATER,
          source: 'manual',
          createdAt: LATER,
          updatedAt: LATER,
          deletedAt: LATER,
        },
      ],
      dailyGoals: [
        {
          id: 'g1',
          effectiveFrom: '2026-12-01',
          source: 'auto',
          calories: 2350,
          proteinG: 160,
          carbsG: 280,
          fatG: 65,
          waterMl: 2800,
          createdAt: EARLIER,
          updatedAt: EARLIER,
        },
      ],
      waterLogs: [
        {
          id: 'l1',
          day: '2026-12-08',
          amountMl: 250,
          loggedAt: LATER,
          createdAt: LATER,
          updatedAt: LATER,
          deletedAt: null,
        },
        {
          id: 'l2',
          day: '2026-12-08',
          amountMl: 500,
          loggedAt: LATER,
          createdAt: LATER,
          updatedAt: LATER,
          deletedAt: LATER,
        },
      ],
      achievements: [{ code: 'profile_completed', unlockedAt: EARLIER }],
    },
  };
}

// The tests below break the fixture on purpose, so they work on loosely typed copies.
type Loose = any;

function parseChanged(change: (backup: Loose) => void, current = 1): ParseResult {
  const copy: Loose = JSON.parse(JSON.stringify(fixture()));
  change(copy);
  return parseBackup(JSON.stringify(copy), current);
}

function errorOf(result: ParseResult): string {
  if (result.ok) throw new Error('expected the file to be refused');
  return result.error;
}

function accepted(result: ParseResult) {
  if (!result.ok) throw new Error(`expected the file to be accepted, but it was refused: ${result.error}`);
  return result;
}

describe('parseBackup: a file the app wrote', () => {
  it('is accepted and gives back exactly the records that were written', () => {
    const result = accepted(parseBackup(JSON.stringify(fixture(), null, 2), 1));
    expect(result.backup).toEqual(fixture());
  });

  it('describes what is in it, counting only what is not deleted or undone', () => {
    const { summary } = accepted(parseBackup(JSON.stringify(fixture()), 1));
    expect(summary).toEqual({ exportedAt: EXPORTED_AT, displayName: 'דני', measurements: 1, waterEntries: 1 });
  });

  it('is accepted when the app has moved on to a newer database version', () => {
    accepted(parseBackup(JSON.stringify(fixture()), 3));
  });

  it('is accepted with no measurements, targets, water or achievements', () => {
    const result = parseChanged((b) => {
      b.data.bodyMeasurements = [];
      b.data.dailyGoals = [];
      b.data.waterLogs = [];
      b.data.achievements = [];
    });
    expect(accepted(result).summary).toMatchObject({ measurements: 0, waterEntries: 0 });
  });

  it('drops fields the app does not know, instead of storing them', () => {
    const result = parseChanged((b) => {
      b.surprise = true;
      b.data.surprise = true;
      b.data.profile.surprise = true;
      b.data.bodyMeasurements[0].surprise = true;
      b.data.dailyGoals[0].surprise = true;
      b.data.waterLogs[0].surprise = true;
      b.data.achievements[0].surprise = true;
    });
    expect(accepted(result).backup).toEqual(fixture());
  });

  it('trims the name and a custom label the way the forms do', () => {
    const result = parseChanged((b) => {
      b.data.profile.displayName = '  דני  ';
      b.data.bodyMeasurements.push({
        id: 'c1',
        type: 'custom',
        customLabel: '  צוואר ',
        value: 38,
        unit: 'cm',
        measuredAt: LATER,
        source: 'manual',
        createdAt: LATER,
        updatedAt: LATER,
        deletedAt: null,
      });
    });
    const { backup } = accepted(result);
    expect(backup.data.profile?.displayName).toBe('דני');
    expect(backup.data.bodyMeasurements[2]?.customLabel).toBe('צוואר');
  });
});

describe('parseBackup: files that are not a backup', () => {
  it('refuses text that is not JSON', () => {
    for (const text of ['', 'hello', '{"app":', '<html></html>']) {
      expect(errorOf(parseBackup(text, 1))).toBe('not_json');
    }
  });

  it('refuses JSON that is not an export of this app', () => {
    for (const value of [[], null, 'text', 7, {}, { app: 'other-app', schemaVersion: 1 }, { schemaVersion: 1, data: {} }]) {
      expect(errorOf(parseBackup(JSON.stringify(value), 1))).toBe('not_backup');
    }
  });

  it('refuses a missing or nonsensical database version', () => {
    for (const version of [undefined, 0, -1, 1.5, '1', null]) {
      expect(errorOf(parseChanged((b) => (b.schemaVersion = version)))).toBe('not_backup');
    }
  });

  it('refuses a file from a newer version of the app instead of half understanding it', () => {
    expect(errorOf(parseChanged((b) => (b.schemaVersion = 2), 1))).toBe('newer_version');
    expect(errorOf(parseChanged((b) => (b.schemaVersion = 8), 7))).toBe('newer_version');
  });

  it('says so when the export holds no profile, because there is nothing to restore', () => {
    expect(errorOf(parseChanged((b) => (b.data.profile = null)))).toBe('no_profile');
  });
});

describe('parseBackup: damaged or edited files', () => {
  const rootCases: Array<[string, (b: Loose) => void]> = [
    ['no data section', (b) => delete b.data],
    ['data is a list', (b) => (b.data = [])],
    ['no export time', (b) => delete b.exportedAt],
    ['an export time without milliseconds', (b) => (b.exportedAt = '2026-12-09T10:00:00Z')],
    ['an export time that is a date only', (b) => (b.exportedAt = '2026-12-09')],
    ['an export time on a day that does not exist', (b) => (b.exportedAt = '2026-02-31T10:00:00.000Z')],
    ['no app version', (b) => delete b.appVersion],
    ['an app version that is not text', (b) => (b.appVersion = 1)],
    ['an app version that is far too long', (b) => (b.appVersion = 'x'.repeat(41))],
    ['no profile key at all', (b) => delete b.data.profile],
    ['a missing list', (b) => delete b.data.waterLogs],
    ['a list that is not a list', (b) => (b.data.dailyGoals = {})],
    ['a record that is not an object', (b) => (b.data.achievements = ['profile_completed'])],
  ];
  for (const [name, change] of rootCases) {
    it(`refuses ${name}`, () => {
      expect(errorOf(parseChanged(change))).toBe('invalid_data');
    });
  }

  it('accepts a list of exactly the largest size and refuses one record more', () => {
    const entry = (i: number) => ({ ...fixture().data.waterLogs[0]!, id: `w${i}` });
    const records = Array.from({ length: MAX_RECORDS_PER_LIST }, (_, i) => entry(i));
    const withRecords = (list: unknown[]) =>
      JSON.stringify({ ...fixture(), data: { ...fixture().data, waterLogs: list } });
    expect(parseBackup(withRecords(records), 1).ok).toBe(true);
    expect(errorOf(parseBackup(withRecords([...records, entry(MAX_RECORDS_PER_LIST)]), 1))).toBe('invalid_data');
  });

  it('accepts only real moments as timestamps', () => {
    expect(isIsoTimestamp(new Date(2026, 11, 9, 12).toISOString())).toBe(true);
    expect(isIsoTimestamp('2026-12-09T10:00:00.000Z')).toBe(true);
    for (const bad of [
      '2026-12-09',
      '2026-12-09T10:00:00Z',
      '2026-12-09T10:00:00.000+02:00',
      '2026-02-31T10:00:00.000Z',
      '2026-12-09T24:00:00.000Z',
      '2026-13-09T10:00:00.000Z',
      '',
      7,
      null,
    ]) {
      expect(isIsoTimestamp(bad)).toBe(false);
    }
  });
});

describe('parseBackup: the profile', () => {
  const refused: Array<[string, (profile: Loose) => void]> = [
    ['another id', (p) => (p.id = 'you')],
    ['an empty name', (p) => (p.displayName = '')],
    ['a name of only spaces', (p) => (p.displayName = '   ')],
    ['a name longer than 30 characters', (p) => (p.displayName = 'א'.repeat(31))],
    ['a name that is not text', (p) => (p.displayName = 5)],
    ['an unknown sex', (p) => (p.sex = 'other')],
    ['an unknown goal', (p) => (p.goal = 'bulk')],
    ['an unknown activity level', (p) => (p.activityLevel = 'extreme')],
    ['a birth date that is not a date', (p) => (p.birthDate = 'yesterday')],
    ['a birth date on a day that does not exist', (p) => (p.birthDate = '1996-02-30')],
    ['an age under 14 on the export day', (p) => (p.birthDate = '2012-12-10')],
    ['an age over 100 on the export day', (p) => (p.birthDate = '1925-12-09')],
    ['a height under 120', (p) => (p.heightCm = 119.9)],
    ['a height over 230', (p) => (p.heightCm = 230.1)],
    ['a height that is text', (p) => (p.heightCm = '180')],
    ['training days over 7', (p) => (p.trainingDaysPerWeek = 8)],
    ['training days under 0', (p) => (p.trainingDaysPerWeek = -1)],
    ['training days that are not whole', (p) => (p.trainingDaysPerWeek = 2.5)],
    ['onboarding that never finished', (p) => (p.onboardingCompletedAt = null)],
    ['a creation time that is not a timestamp', (p) => (p.createdAt = 'last week')],
    ['an update time that is missing', (p) => delete p.updatedAt],
  ];
  for (const [name, change] of refused) {
    it(`refuses ${name}`, () => {
      expect(errorOf(parseChanged((b) => change(b.data.profile)))).toBe('invalid_data');
    });
  }

  it('accepts the edges of every range', () => {
    const edges: Array<[string, (profile: Loose) => void]> = [
      ['a name of exactly 30 characters', (p) => (p.displayName = 'א'.repeat(30))],
      ['a height of exactly 120', (p) => (p.heightCm = 120)],
      ['a height of exactly 230', (p) => (p.heightCm = 230)],
      ['0 training days', (p) => (p.trainingDaysPerWeek = 0)],
      ['7 training days', (p) => (p.trainingDaysPerWeek = 7)],
      ['an age of exactly 14 on the export day', (p) => (p.birthDate = '2012-12-09')],
      ['an age of exactly 100 on the export day', (p) => (p.birthDate = '1925-12-10')],
    ];
    for (const [name, change] of edges) {
      const result = parseChanged((b) => change(b.data.profile));
      expect(result.ok, name).toBe(true);
    }
  });

  it('judges the age on the day the file was written, not on the day it is restored', () => {
    const exportedIn2020 = new Date(2020, 5, 1, 12, 0, 0).toISOString();
    // 100 on the export day: refused if judged today (106), accepted when judged then.
    const old = parseChanged((b) => {
      b.exportedAt = exportedIn2020;
      b.data.profile.birthDate = '1920-06-01';
    });
    expect(old.ok).toBe(true);
    // 10 on the export day: accepted if judged today (16), refused when judged then.
    const young = parseChanged((b) => {
      b.exportedAt = exportedIn2020;
      b.data.profile.birthDate = '2010-01-01';
    });
    expect(errorOf(young)).toBe('invalid_data');
  });
});

describe('parseBackup: measurements', () => {
  const base = (): Loose => ({
    id: 'x1',
    type: 'waist',
    value: 85,
    unit: 'cm',
    measuredAt: LATER,
    source: 'manual',
    createdAt: LATER,
    updatedAt: LATER,
    deletedAt: null,
  });
  const withMeasurement = (change: (m: Loose) => void): ParseResult =>
    parseChanged((b) => {
      const m = base();
      change(m);
      b.data.bodyMeasurements.push(m);
    });

  const refused: Array<[string, (m: Loose) => void]> = [
    ['a weight under 30 kg', (m) => Object.assign(m, { type: 'weight', unit: 'kg', value: 29.9 })],
    ['a weight over 300 kg', (m) => Object.assign(m, { type: 'weight', unit: 'kg', value: 300.1 })],
    ['a weight in centimetres', (m) => Object.assign(m, { type: 'weight', unit: 'cm', value: 80 })],
    ['a length in kilograms', (m) => (m.unit = 'kg')],
    ['a length of 0', (m) => (m.value = 0)],
    ['a negative length', (m) => (m.value = -5)],
    ['a length over 400 cm', (m) => (m.value = 400.1)],
    ['a value that is text', (m) => (m.value = '85')],
    ['a value that is not a number', (m) => (m.value = null)],
    ['an unknown type', (m) => (m.type = 'neck')],
    ['an unknown source', (m) => (m.source = 'import')],
    ['an id with a space', (m) => (m.id = 'a b')],
    ['an empty id', (m) => (m.id = '')],
    ['an id that is not text', (m) => (m.id = 12)],
    ['a label on a measurement that is not custom', (m) => (m.customLabel = 'צוואר')],
    ['a custom measurement without a label', (m) => Object.assign(m, { type: 'custom' })],
    ['a custom label of only spaces', (m) => Object.assign(m, { type: 'custom', customLabel: '  ' })],
    ['a custom label over 40 characters', (m) => Object.assign(m, { type: 'custom', customLabel: 'א'.repeat(41) })],
    ['a measuring time on a day that does not exist', (m) => (m.measuredAt = '2026-02-31T08:00:00.000Z')],
    ['a deleted time that is not a timestamp', (m) => (m.deletedAt = 'x')],
    ['no deleted marker at all', (m) => delete m.deletedAt],
    ['the same id as another measurement', (m) => (m.id = 'm2')],
  ];
  for (const [name, change] of refused) {
    it(`refuses ${name}`, () => {
      expect(errorOf(withMeasurement(change))).toBe('invalid_data');
    });
  }

  it('accepts lengths, custom measurements and the edges of the weight range', () => {
    const accepts: Array<[string, (m: Loose) => void]> = [
      ['a waist in centimetres', () => undefined],
      ['a length of exactly 400 cm', (m) => (m.value = 400)],
      ['a weight of exactly 30 kg', (m) => Object.assign(m, { type: 'weight', unit: 'kg', value: 30 })],
      ['a weight of exactly 300 kg', (m) => Object.assign(m, { type: 'weight', unit: 'kg', value: 300 })],
      ['a custom label of exactly 40 characters', (m) => Object.assign(m, { type: 'custom', customLabel: 'א'.repeat(40) })],
      ['a deleted measurement', (m) => (m.deletedAt = LATER)],
    ];
    for (const [name, change] of accepts) expect(withMeasurement(change).ok, name).toBe(true);
  });
});

describe('parseBackup: daily targets', () => {
  const withGoals = (change: (g: Loose) => void): ParseResult =>
    parseChanged((b) => {
      const g = { ...b.data.dailyGoals[0], id: 'g2', effectiveFrom: '2026-12-05' };
      change(g);
      b.data.dailyGoals.push(g);
    });

  const outside: Array<[string, string, number]> = [
    ['calories', 'calories', 799],
    ['calories', 'calories', 6001],
    ['protein', 'proteinG', 19],
    ['protein', 'proteinG', 401],
    ['carbohydrates', 'carbsG', -1],
    ['carbohydrates', 'carbsG', 901],
    ['fat', 'fatG', 9],
    ['fat', 'fatG', 301],
    ['water', 'waterMl', 499],
    ['water', 'waterMl', 8001],
  ];
  for (const [label, field, value] of outside) {
    it(`refuses ${label} of ${value}`, () => {
      expect(errorOf(withGoals((g) => (g[field] = value)))).toBe('invalid_data');
    });
  }

  it('refuses a target that is not a whole number', () => {
    expect(errorOf(withGoals((g) => (g.calories = 2350.5)))).toBe('invalid_data');
  });

  it('refuses an unknown source, a bad day and a bad time', () => {
    expect(errorOf(withGoals((g) => (g.source = 'copied')))).toBe('invalid_data');
    expect(errorOf(withGoals((g) => (g.effectiveFrom = '2026-12-32')))).toBe('invalid_data');
    expect(errorOf(withGoals((g) => (g.createdAt = 'x')))).toBe('invalid_data');
  });

  it('refuses two sets of targets that start on the same day, as the database would', () => {
    expect(errorOf(withGoals((g) => (g.effectiveFrom = '2026-12-01')))).toBe('invalid_data');
  });

  it('refuses two sets of targets with the same id', () => {
    expect(errorOf(withGoals((g) => (g.id = 'g1')))).toBe('invalid_data');
  });

  it('accepts the edges of every range', () => {
    const edges = { calories: 800, proteinG: 20, carbsG: 0, fatG: 10, waterMl: 500 };
    const top = { calories: 6000, proteinG: 400, carbsG: 900, fatG: 300, waterMl: 8000 };
    expect(withGoals((g) => Object.assign(g, edges)).ok).toBe(true);
    expect(withGoals((g) => Object.assign(g, top)).ok).toBe(true);
  });
});

describe('parseBackup: water and achievements', () => {
  const withWater = (change: (w: Loose) => void): ParseResult =>
    parseChanged((b) => {
      const w = { ...b.data.waterLogs[0], id: 'l3' };
      change(w);
      b.data.waterLogs.push(w);
    });

  it('refuses an entry outside 50 to 2000 ml, or one that is not whole', () => {
    for (const amount of [49, 2001, 250.5, 0, -250, '250', null]) {
      expect(errorOf(withWater((w) => (w.amountMl = amount)))).toBe('invalid_data');
    }
  });

  it('accepts entries of exactly 50 and 2000 ml', () => {
    expect(withWater((w) => (w.amountMl = 50)).ok).toBe(true);
    expect(withWater((w) => (w.amountMl = 2000)).ok).toBe(true);
  });

  it('refuses a day that does not exist, a bad time, or a repeated id', () => {
    expect(errorOf(withWater((w) => (w.day = '2026-13-01')))).toBe('invalid_data');
    expect(errorOf(withWater((w) => (w.loggedAt = 'noon')))).toBe('invalid_data');
    expect(errorOf(withWater((w) => (w.id = 'l1')))).toBe('invalid_data');
    expect(errorOf(withWater((w) => delete w.deletedAt))).toBe('invalid_data');
  });

  it('refuses an unknown achievement, a bad time, or the same achievement twice', () => {
    expect(errorOf(parseChanged((b) => b.data.achievements.push({ code: 'marathon', unlockedAt: LATER })))).toBe('invalid_data');
    expect(errorOf(parseChanged((b) => (b.data.achievements[0].unlockedAt = 'x')))).toBe('invalid_data');
    expect(
      errorOf(parseChanged((b) => b.data.achievements.push({ code: 'profile_completed', unlockedAt: LATER }))),
    ).toBe('invalid_data');
  });

  it('accepts both achievements', () => {
    const result = parseChanged((b) => b.data.achievements.push({ code: 'water_goal_reached', unlockedAt: LATER }));
    expect(accepted(result).backup.data.achievements).toHaveLength(2);
  });
});
