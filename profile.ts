import { withTx, type Tx } from '../db';
import type { Profile } from '../../domain/types';

const STORE = 'profile';
const KEY = 'me';

export function get(tx?: Tx): Promise<Profile | undefined> {
  return withTx(tx, [STORE], 'readonly', (t) => t.store(STORE).get<Profile>(KEY));
}

export function put(profile: Profile, tx?: Tx): Promise<void> {
  return withTx(tx, [STORE], 'readwrite', (t) => t.store(STORE).put(profile));
}
