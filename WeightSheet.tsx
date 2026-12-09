import { useEffect, useId, useState } from 'react';
import { classifyError } from '../../core/errors';
import { logWeight } from '../../core/services';
import { Button, NumberField, Sheet, useToast } from '../../design/ui';
import { parseDecimal } from '../../domain/numbers';
import { LIMITS, validateNumber } from '../../domain/validation';
import { fieldErrorText } from '../../i18n/format';
import { he } from '../../i18n/he';

interface Props {
  open: boolean;
  onClose: () => void;
  /** The latest saved weight, offered as the starting value. */
  currentKg: number | undefined;
}

/** Records a new weight. Shared by the Home screen and the profile. */
export function WeightSheet({ open, onClose, currentKg }: Props) {
  const toast = useToast();
  const formId = useId();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  // Start from the latest weight each time the sheet opens. `currentKg` is deliberately not a
  // dependency: a reload while the person is typing must not overwrite what they typed.
  useEffect(() => {
    if (!open) return;
    setValue(currentKg === undefined ? '' : String(currentKg));
    setError(undefined);
    setSaving(false);
  }, [open]);

  const save = async () => {
    if (saving) return;
    const problem = validateNumber(value, LIMITS.weightKg);
    if (problem) {
      setError(fieldErrorText(problem));
      return;
    }
    setSaving(true);
    try {
      await logWeight(parseDecimal(value));
      toast.show({ message: he.home.weight.saved });
      onClose();
    } catch (cause) {
      setError(classifyError(cause) === 'storage_full' ? he.errors.storageFull : he.errors.unknown);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={he.home.weight.sheetTitle}
      footer={
        <Button type="submit" form={formId} variant="primary" full loading={saving}>
          {he.home.weight.sheetSave}
        </Button>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <NumberField
          autoFocus
          label={he.home.weight.sheetLabel}
          unit={he.units.kg}
          value={value}
          error={error}
          onChange={(next) => {
            setValue(next);
            setError(undefined);
          }}
        />
      </form>
    </Sheet>
  );
}
