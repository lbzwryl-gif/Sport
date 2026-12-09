import { withTx, type Tx } from '../db';

const STORE = 'meta';

export type MetaKey = 'lastBackupAt';

interface MetaRecord {
  key: MetaKey;
  value: string;
}

export async function get(key: MetaKey, tx?: Tx): Promise<string | undefined> {
  const record = await withTx(tx, [STORE], 'readonly', (t) => t.store(STORE).get<MetaRecord>(key));
  return record?.value;
}

export function set(key: MetaKey, value: string, tx?: Tx): Promise<void> {
  return withTx(tx, [STORE], 'readwrite', (t) => t.store(STORE).put({ key, value } satisfies MetaRecord));
}
