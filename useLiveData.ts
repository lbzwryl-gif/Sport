import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribe, type Topic } from './events';

export interface LiveData<T> {
  data: T | undefined;
  error: Error | null;
  /** True only until the first load finishes; later reloads keep showing the previous data. */
  loading: boolean;
  reload: () => void;
}

interface State<T> {
  data: T | undefined;
  error: Error | null;
  loading: boolean;
}

const toError = (cause: unknown): Error => (cause instanceof Error ? cause : new Error(String(cause)));

/**
 * Loads data and reloads it when one of `topics` changes, when the app returns to the
 * foreground, or when `deps` change. Results of superseded loads are discarded.
 */
export function useLiveData<T>(
  loader: () => Promise<T>,
  topics: readonly Topic[],
  deps: readonly unknown[] = [],
): LiveData<T> {
  const loaderRef = useRef(loader);
  const sequence = useRef(0);
  const [state, setState] = useState<State<T>>({ data: undefined, error: null, loading: true });
  const topicKey = topics.join('|');
  const depsKey = deps.map(String).join('|');

  useEffect(() => {
    loaderRef.current = loader;
  });

  const load = useCallback(() => {
    sequence.current += 1;
    const id = sequence.current;
    loaderRef.current().then(
      (data) => {
        if (id === sequence.current) setState({ data, error: null, loading: false });
      },
      (cause: unknown) => {
        if (id === sequence.current) setState((s) => ({ data: s.data, error: toError(cause), loading: false }));
      },
    );
  }, []);

  useEffect(() => {
    load();
    const unsubscribe = subscribe(topicKey === '' ? [] : (topicKey.split('|') as Topic[]), load);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      sequence.current += 1;
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [topicKey, depsKey, load]);

  return { ...state, reload: load };
}
