/**
 * The only file that talks to IndexedDB. Everything above it works with typed records.
 *
 * Schema changes: add an `if (oldVersion < N)` block to `upgrade` and raise DB_VERSION.
 * Never edit an earlier block, because devices upgrade from whichever version they have.
 */
export const DB_NAME = 'futurebody';
export const DB_VERSION = 1;

export const STORE_NAMES = [
  'profile',
  'body_measurements',
  'daily_goals',
  'water_logs',
  'achievements',
  'meta',
] as const;
export type StoreName = (typeof STORE_NAMES)[number];

export interface StoreHandle {
  get<T>(key: IDBValidKey): Promise<T | undefined>;
  getAll<T>(): Promise<T[]>;
  getAllByIndex<T>(index: string, query: IDBValidKey | IDBKeyRange): Promise<T[]>;
  put(value: unknown): Promise<void>;
  delete(key: IDBValidKey): Promise<void>;
  clear(): Promise<void>;
}

/** A transaction scope. Repositories accept one so a service can write several stores atomically. */
export interface Tx {
  store(name: StoreName): StoreHandle;
}

/** The browser cannot give this app a database (private mode, blocked storage, old browser). */
export class StorageUnavailableError extends Error {
  override name = 'StorageUnavailableError';
}

let dbPromise: Promise<IDBDatabase> | null = null;

function upgrade(db: IDBDatabase, oldVersion: number): void {
  if (oldVersion < 1) {
    db.createObjectStore('profile', { keyPath: 'id' });
    const measurements = db.createObjectStore('body_measurements', { keyPath: 'id' });
    measurements.createIndex('by_type', 'type');
    db.createObjectStore('daily_goals', { keyPath: 'id' });
    const water = db.createObjectStore('water_logs', { keyPath: 'id' });
    water.createIndex('by_day', 'day');
    db.createObjectStore('achievements', { keyPath: 'code' });
    db.createObjectStore('meta', { keyPath: 'key' });
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new StorageUnavailableError('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => upgrade(request.result, event.oldVersion);
    request.onsuccess = () => {
      const db = request.result;
      // Another tab or a delete request needs the database: let go, and reopen on next use.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () =>
      reject(new StorageUnavailableError(request.error?.message ?? 'IndexedDB open failed'));
  });
}

export function getDb(): Promise<IDBDatabase> {
  if (dbPromise !== null) return dbPromise;
  const opening = openDb();
  dbPromise = opening;
  opening.catch(() => {
    if (dbPromise === opening) dbPromise = null;
  });
  return opening;
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function handle(store: IDBObjectStore): StoreHandle {
  return {
    get: <T>(key: IDBValidKey) => request(store.get(key)) as Promise<T | undefined>,
    getAll: <T>() => request(store.getAll()) as Promise<T[]>,
    getAllByIndex: <T>(index: string, query: IDBValidKey | IDBKeyRange) =>
      request(store.index(index).getAll(query)) as Promise<T[]>,
    put: async (value) => {
      await request(store.put(value));
    },
    delete: async (key) => {
      await request(store.delete(key));
    },
    clear: async () => {
      await request(store.clear());
    },
  };
}

/**
 * Runs `work` inside one transaction. The transaction commits when `work` finishes and aborts
 * (undoing every write) when it throws. Inside `work`, only await calls that go through `tx`:
 * a transaction closes itself as soon as it has nothing left to do.
 */
export async function runTx<R>(
  stores: readonly StoreName[],
  mode: IDBTransactionMode,
  work: (tx: Tx) => Promise<R>,
): Promise<R> {
  const db = await getDb();
  const idbTx = db.transaction([...stores], mode);
  const finished = new Promise<void>((resolve, reject) => {
    idbTx.oncomplete = () => resolve();
    idbTx.onerror = () => reject(idbTx.error ?? new Error('IndexedDB transaction failed'));
    idbTx.onabort = () => reject(idbTx.error ?? new Error('IndexedDB transaction aborted'));
  });
  // When `work` throws first nobody awaits `finished`; mark it handled to avoid a stray rejection.
  finished.catch(() => undefined);
  const tx: Tx = { store: (name) => handle(idbTx.objectStore(name)) };
  let result: R;
  try {
    result = await work(tx);
  } catch (error) {
    try {
      idbTx.abort();
    } catch {
      /* the transaction had already finished */
    }
    throw error;
  }
  await finished;
  return result;
}

/** Joins the caller's transaction when given one, otherwise runs in its own. */
export function withTx<R>(
  existing: Tx | undefined,
  stores: readonly StoreName[],
  mode: IDBTransactionMode,
  work: (tx: Tx) => Promise<R>,
): Promise<R> {
  return existing ? work(existing) : runTx(stores, mode, work);
}

/** Closes the connection; the next call reopens it. */
export async function closeDb(): Promise<void> {
  const opening = dbPromise;
  dbPromise = null;
  if (opening) {
    try {
      (await opening).close();
    } catch {
      /* it never opened */
    }
  }
}

/** Removes the whole database. For tests: the app clears its stores instead. */
export async function deleteDatabase(): Promise<void> {
  await closeDb();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('IndexedDB delete failed'));
    req.onblocked = () => resolve();
  });
}
