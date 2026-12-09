import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDb, DB_NAME, DB_VERSION, deleteDatabase, getDb, runTx, StorageUnavailableError, STORE_NAMES } from '../src/core/db';
import { classifyError } from '../src/core/errors';
import { newId } from '../src/core/id';
import { measurementsRepo, profileRepo } from '../src/core/repositories';
import { storage } from '../src/core/storage';
import { NOW, onboardingInput } from './helpers';
import { completeOnboarding } from '../src/core/services';

beforeEach(async () => {
  await deleteDatabase();
});

/** Replaces a global for the length of `run`, then puts the original back. */
async function withGlobal<T>(name: string, replacement: unknown, run: () => T | Promise<T>): Promise<T> {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value: replacement, configurable: true, writable: true });
  try {
    return await run();
  } finally {
    if (original) Object.defineProperty(globalThis, name, original);
    else Reflect.deleteProperty(globalThis, name);
  }
}

describe('database schema', () => {
  it('creates every store with its key and indexes', async () => {
    const db = await getDb();
    expect(db.name).toBe(DB_NAME);
    expect(db.version).toBe(DB_VERSION);
    expect([...db.objectStoreNames].sort()).toEqual([...STORE_NAMES].sort());

    const tx = db.transaction([...STORE_NAMES], 'readonly');
    expect(tx.objectStore('profile').keyPath).toBe('id');
    expect(tx.objectStore('achievements').keyPath).toBe('code');
    expect(tx.objectStore('meta').keyPath).toBe('key');
    expect([...tx.objectStore('body_measurements').indexNames]).toEqual(['by_type']);
    expect([...tx.objectStore('water_logs').indexNames]).toEqual(['by_day']);
    expect([...tx.objectStore('daily_goals').indexNames]).toEqual([]);
  });

  it('reuses one connection while it is open', async () => {
    const first = getDb();
    const second = getDb();
    expect(second).toBe(first);
  });

  it('keeps data across closing and reopening the connection', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await closeDb();
    expect((await profileRepo.get())?.displayName).toBe('דני');
    expect(await measurementsRepo.listActive('weight')).toHaveLength(1);
  });

  it('can be wiped and recreated empty', async () => {
    await completeOnboarding(onboardingInput(), NOW);
    await deleteDatabase();
    expect(await profileRepo.get()).toBeUndefined();
  });

  it('rejects a transaction that asks for a store that does not exist', async () => {
    // @ts-expect-error not a store name: proves the type system also guards this
    await expect(runTx(['nope'], 'readonly', async () => 1)).rejects.toThrow();
  });
});

describe('classifyError', () => {
  it('tells storage problems apart', () => {
    expect(classifyError(new StorageUnavailableError('blocked'))).toBe('storage_unavailable');
    const full = new Error('disk full');
    full.name = 'QuotaExceededError';
    expect(classifyError(full)).toBe('storage_full');
    expect(classifyError(new Error('anything else'))).toBe('unknown');
    expect(classifyError('a string')).toBe('unknown');
    expect(classifyError(null)).toBe('unknown');
  });
});

describe('newId', () => {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('makes unique version-4 UUIDs', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newId()));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id).toMatch(uuid);
  });

  it('still works when randomUUID is missing (older iOS)', async () => {
    const real = globalThis.crypto;
    const withoutUuid = {
      getRandomValues: (bytes: Parameters<Crypto['getRandomValues']>[0]) => real.getRandomValues(bytes),
    };
    await withGlobal('crypto', withoutUuid, () => {
      for (let i = 0; i < 50; i += 1) expect(newId()).toMatch(uuid);
    });
  });

  it('still works with no crypto at all', async () => {
    await withGlobal('crypto', undefined, () => {
      const ids = new Set(Array.from({ length: 50 }, () => newId()));
      expect(ids.size).toBe(50);
      for (const id of ids) expect(id).toMatch(uuid);
    });
  });
});

describe('storage (small UI preferences)', () => {
  function fakeLocalStorage(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial));
    return {
      get length() {
        return data.size;
      },
      key: (i: number) => [...data.keys()][i] ?? null,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      data,
    };
  }

  it('namespaces its keys and only clears its own', async () => {
    const fake = fakeLocalStorage({ other: 'keep me' });
    await withGlobal('localStorage', fake, () => {
      storage.set('install.dismissed', '1');
      expect(fake.data.get('fb.install.dismissed')).toBe('1');
      expect(storage.get('install.dismissed')).toBe('1');
      expect(storage.get('missing')).toBeNull();
      storage.remove('install.dismissed');
      expect(storage.get('install.dismissed')).toBeNull();

      storage.set('a', '1');
      storage.set('b', '2');
      storage.clearAll();
      expect([...fake.data.keys()]).toEqual(['other']);
    });
  });

  it('never throws when the browser refuses storage', async () => {
    const refusing = {
      get length(): number {
        throw new Error('denied');
      },
      key: () => {
        throw new Error('denied');
      },
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    await withGlobal('localStorage', refusing, () => {
      expect(storage.get('x')).toBeNull();
      expect(() => storage.set('x', '1')).not.toThrow();
      expect(() => storage.remove('x')).not.toThrow();
      expect(() => storage.clearAll()).not.toThrow();
    });
  });
});
