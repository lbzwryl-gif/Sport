import { useEffect, useId, useState } from 'react';
import { classifyError } from '../../core/errors';
import { updateProfile } from '../../core/services';
import { Button, Sheet, useToast } from '../../design/ui';
import type { Profile } from '../../domain/types';
import { parsePersonal, PERSONAL_FIELDS } from '../../domain/validation';
import { he } from '../../i18n/he';
import { draftFromProfile } from '../forms/drafts';
import { BodyFields, IdentityFields, PlanFields } from '../forms/fields';
import { useProfileDraft } from '../forms/useProfileDraft';

interface Props {
  open: boolean;
  onClose: () => void;
  profile: Profile;
}

/** Edits name, sex, date of birth, height, goal, activity and training days. Weight has its own sheet. */
export function PersonalSheet({ open, onClose, profile }: Props) {
  const toast = useToast();
  const formId = useId();
  const api = useProfileDraft(() => draftFromProfile(profile));
  const { reset } = api;
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>(undefined);

  // Start from what is saved each time the sheet opens. `profile` is not a dependency on purpose:
  // a reload while the person is editing must not overwrite their changes.
  useEffect(() => {
    if (!open) return;
    reset(draftFromProfile(profile));
    setSaveError(undefined);
    setSaving(false);
  }, [open, reset]);

  const save = async () => {
    if (saving) return;
    if (!api.validate(PERSONAL_FIELDS)) return;
    const personal = parsePersonal(api.draft);
    if (!personal) return;
    setSaving(true);
    setSaveError(undefined);
    try {
      await updateProfile(personal);
      toast.show({ message: he.profile.savedPersonal });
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
      title={he.profile.editPersonal}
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
        <IdentityFields api={api} />
        <BodyFields api={api} />
        <PlanFields api={api} />
      </form>
    </Sheet>
  );
}
