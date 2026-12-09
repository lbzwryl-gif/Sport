import { useEffect, useId, useState } from 'react';
import { classifyError } from '../../core/errors';
import { saveTargets } from '../../core/services';
import { Button, Sheet, useToast } from '../../design/ui';
import type { TargetsResult } from '../../domain/targets';
import type { DailyGoals } from '../../domain/types';
import { parseTargets, TARGET_FIELDS } from '../../domain/validation';
import { he } from '../../i18n/he';
import { draftFromTargets } from '../forms/drafts';
import { TargetFields } from '../forms/fields';
import { TargetsGuidance } from '../forms/TargetsGuidance';
import { useProfileDraft } from '../forms/useProfileDraft';

interface Props {
  open: boolean;
  onClose: () => void;
  goals: DailyGoals | undefined;
  /** What the formulas suggest for the current details and weight. */
  suggestion: TargetsResult | null;
}

/** Edits the daily targets by hand, with a way back to the formula values. */
export function TargetsSheet({ open, onClose, goals, suggestion }: Props) {
  const toast = useToast();
  const formId = useId();
  const api = useProfileDraft(() => draftFromTargets(goals));
  const { reset } = api;
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>(undefined);

  // `goals` is not a dependency on purpose: a reload while the person is editing must not overwrite their changes.
  useEffect(() => {
    if (!open) return;
    reset(draftFromTargets(goals));
    setSaveError(undefined);
    setSaving(false);
  }, [open, reset]);

  const save = async () => {
    if (saving) return;
    if (!api.validate(TARGET_FIELDS)) return;
    const targets = parseTargets(api.draft);
    if (!targets) return;
    setSaving(true);
    setSaveError(undefined);
    try {
      await saveTargets(targets);
      toast.show({ message: he.profile.savedTargets });
      onClose();
    } catch (cause) {
      setSaveError(classifyError(cause) === 'storage_full' ? he.errors.storageFull : he.profile.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={he.profile.editTargets}
      footer={
        <>
          {saveError ? (
            <p className="field__error" role="alert">
              {saveError}
            </p>
          ) : null}
          <Button type="submit" form={formId} variant="primary" full loading={saving}>
            {he.common.save}
          </Button>
          <Button variant="ghost" full onClick={onClose}>
            {he.common.cancel}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <TargetFields api={api} />
        <TargetsGuidance suggestion={suggestion} api={api} />
      </form>
    </Sheet>
  );
}
