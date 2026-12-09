/**
 * A tiny change bus. Services call `emit` after they write; screens subscribe through
 * `useLiveData` and reload, so every screen always shows what is actually stored.
 */
export type Topic = 'profile' | 'measurements' | 'goals' | 'water' | 'achievements' | 'meta';

export const ALL_TOPICS: readonly Topic[] = [
  'profile',
  'measurements',
  'goals',
  'water',
  'achievements',
  'meta',
];

interface Subscription {
  topics: ReadonlySet<Topic>;
  listener: () => void;
}

const subscriptions = new Set<Subscription>();

export function subscribe(topics: readonly Topic[], listener: () => void): () => void {
  const subscription: Subscription = { topics: new Set(topics), listener };
  subscriptions.add(subscription);
  return () => {
    subscriptions.delete(subscription);
  };
}

export function emit(...topics: Topic[]): void {
  const changed = new Set(topics);
  for (const subscription of [...subscriptions]) {
    for (const topic of subscription.topics) {
      if (changed.has(topic)) {
        subscription.listener();
        break;
      }
    }
  }
}
