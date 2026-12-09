import { Button, Note, Num, Panel, Row, Rows } from '../../design/ui';
import { MACRO_MISMATCH_KCAL, macroCalories, type TargetsResult } from '../../domain/targets';
import { parseTargets, targetsToFields } from '../../domain/validation';
import { formatNumber } from '../../i18n/format';
import { he } from '../../i18n/he';
import type { DraftApi } from './useProfileDraft';
import './forms.css';

const TARGET_KEYS = ['calories', 'proteinG', 'carbsG', 'fatG', 'waterMl'] as const;

/** Resting and total daily energy use, both labelled as estimates. */
export function EnergySummary({ result }: { result: TargetsResult }) {
  const estimate = <span className="tag">{he.targets.estimateTag}</span>;
  return (
    <Panel pad={false}>
      <Rows>
        <Row
          title={
            <>
              {he.targets.resting} {estimate}
            </>
          }
          end={
            <>
              <Num>{formatNumber(result.bmr)}</Num>
              <span>{he.units.kcal}</span>
            </>
          }
        />
        <Row
          title={
            <>
              {he.targets.daily} {estimate}
            </>
          }
          end={
            <>
              <Num>{formatNumber(result.tdee)}</Num>
              <span>{he.units.kcal}</span>
            </>
          }
        />
      </Rows>
    </Panel>
  );
}

interface GuidanceProps {
  /** What the formulas suggest for the current details; null when the details are incomplete. */
  suggestion: TargetsResult | null;
  api: DraftApi;
}

/**
 * Plain-language help under the target fields: why a number was changed for safety, a warning when
 * the macros do not add up to the calories, a way back to the formula values, and the disclaimer.
 */
export function TargetsGuidance({ suggestion, api }: GuidanceProps) {
  const suggestedFields = suggestion ? targetsToFields(suggestion.targets) : null;
  const edited =
    suggestedFields !== null && TARGET_KEYS.some((key) => api.draft[key].trim() !== suggestedFields[key]);

  const typed = parseTargets(api.draft);
  const mismatch = typed ? Math.round(Math.abs(macroCalories(typed) - typed.calories)) : 0;

  return (
    <div className="targets-notes">
      {suggestion?.notes.includes('under18_no_deficit') ? <Note>{he.targets.under18}</Note> : null}
      {suggestion?.notes.includes('calorie_floor') ? (
        <Note>{he.targets.floor(formatNumber(suggestion.targets.calories))}</Note>
      ) : null}
      {mismatch > MACRO_MISMATCH_KCAL ? <Note>{he.targets.macroMismatch(formatNumber(mismatch))}</Note> : null}
      {edited && suggestedFields ? (
        <Button size="sm" variant="secondary" icon="refresh" onClick={() => api.patch(suggestedFields)}>
          {he.targets.recalc}
        </Button>
      ) : null}
      <p className="targets-disclaimer">{he.targets.disclaimer}</p>
    </div>
  );
}
