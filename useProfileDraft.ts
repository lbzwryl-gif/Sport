import { useCallback, useState } from 'react';
import { validateDraft, type DraftErrors, type DraftField, type ProfileDraft } from '../../domain/validation';

export interface DraftApi {
  draft: ProfileDraft;
  errors: DraftErrors;
  set: <K extends DraftField>(field: K, value: ProfileDraft[K]) => void;
  /** Changes several fields at once (used when targets are recalculated). */
  patch: (values: Partial<ProfileDraft>) => void;
  /** Replaces the whole draft and clears errors (used when a sheet opens). */
  reset: (draft: ProfileDraft) => void;
  /** Shows errors for the given fields. Returns true when all of them are valid. */
  validate: (fields: readonly DraftField[]) => boolean;
}

interface State {
  draft: ProfileDraft;
  errors: DraftErrors;
}

/**
 * Errors appear when the person tries to continue, not while they are still typing. Once a field
 * shows an error it is re-checked on every change, so the message disappears as soon as it is fixed.
 */
function refreshErrors(errors: DraftErrors, draft: ProfileDraft, changed: readonly DraftField[]): DraftErrors {
  let next: DraftErrors | null = null;
  for (const field of changed) {
    if (!errors[field]) continue;
    next ??= { ...errors };
    const fresh = validateDraft(draft, [field])[field];
    if (fresh) next[field] = fresh;
    else delete next[field];
  }
  return next ?? errors;
}

export function useProfileDraft(initial: () => ProfileDraft): DraftApi {
  const [state, setState] = useState<State>(() => ({ draft: initial(), errors: {} }));

  const set = useCallback(<K extends DraftField>(field: K, value: ProfileDraft[K]) => {
    setState(({ draft, errors }) => {
      const next: ProfileDraft = { ...draft, [field]: value };
      return { draft: next, errors: refreshErrors(errors, next, [field]) };
    });
  }, []);

  const patch = useCallback((values: Partial<ProfileDraft>) => {
    setState(({ draft, errors }) => {
      const next: ProfileDraft = { ...draft, ...values };
      const changed = Object.keys(values) as DraftField[];
      return { draft: next, errors: refreshErrors(errors, next, changed) };
    });
  }, []);

  const reset = useCallback((draft: ProfileDraft) => {
    setState({ draft, errors: {} });
  }, []);

  const draft = state.draft;
  const validate = useCallback(
    (fields: readonly DraftField[]) => {
      const errors = validateDraft(draft, fields);
      setState((current) => ({ ...current, errors }));
      return Object.keys(errors).length === 0;
    },
    [draft],
  );

  return { draft, errors: state.errors, set, patch, reset, validate };
}
