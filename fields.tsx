import { useEffect, useId, useState, type ReactNode } from 'react';
import { pad2 } from '../../domain/dates';
import { he } from '../../i18n/he';
import { Icon } from '../icons';

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** Groups of buttons cannot point a <label> at one input, so they name the group instead. */
  group?: boolean;
  children: ReactNode;
}

/** Label, control, and one line of help or error text. An error replaces the hint. */
export function Field({ id, label, hint, error, group, children }: FieldProps) {
  const message = error ?? hint;
  return (
    <div className="field">
      {group ? (
        <span className="field__label" id={`${id}-label`}>
          {label}
        </span>
      ) : (
        <label className="field__label" htmlFor={id}>
          {label}
        </label>
      )}
      {children}
      {message ? (
        <p className={error ? 'field__error' : 'field__hint'} id={`${id}-msg`} role={error ? 'alert' : undefined}>
          {message}
        </p>
      ) : null}
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  placeholder?: string;
  maxLength?: number;
  autoComplete?: string;
}

export function TextField({ label, value, onChange, error, hint, placeholder, maxLength, autoComplete }: TextFieldProps) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <div className="input-wrap" data-invalid={error ? 'true' : undefined}>
        <input
          id={id}
          className="input"
          type="text"
          value={value}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete={autoComplete ?? 'off'}
          enterKeyHint="next"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </Field>
  );
}

interface NumberFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  error?: string;
  hint?: string;
  placeholder?: string;
  /** Whole numbers only: shows the digits-only keyboard. */
  integer?: boolean;
  autoFocus?: boolean;
}

/** Numbers are kept as text while typing, so "80." and "80,5" are not rejected half-way. */
export function NumberField({ label, value, onChange, unit, error, hint, placeholder, integer, autoFocus }: NumberFieldProps) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <div className="input-wrap" data-invalid={error ? 'true' : undefined}>
        <input
          id={id}
          className="input"
          type="text"
          inputMode={integer ? 'numeric' : 'decimal'}
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          autoFocus={autoFocus}
          enterKeyHint="done"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        {unit ? <span className="input-unit">{unit}</span> : null}
      </div>
    </Field>
  );
}

interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

interface ChoiceProps<T extends string> {
  label: string;
  value: T | '';
  onChange: (value: T) => void;
  options: readonly ChoiceOption<T>[];
  hint?: string;
  error?: string;
}

/** Two or three short options side by side. */
export function Segmented<T extends string>({ label, value, onChange, options, hint, error }: ChoiceProps<T>) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error} group>
      <div
        className="seg"
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className="seg__item"
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </Field>
  );
}

/** Options that need a title and an explanation each, one per row. */
export function ChoiceList<T extends string>({ label, value, onChange, options, hint, error }: ChoiceProps<T>) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error} group>
      <div
        className="choices"
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className="choice"
            onClick={() => onChange(option.value)}
          >
            <span className="choice__main">
              <span className="choice__title" style={{ display: 'block' }}>
                {option.label}
              </span>
              {option.hint ? (
                <span className="choice__hint" style={{ display: 'block' }}>
                  {option.hint}
                </span>
              ) : null}
            </span>
            <span className="choice__radio" aria-hidden="true" />
          </button>
        ))}
      </div>
    </Field>
  );
}

interface DayPickerProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  hint?: string;
  error?: string;
}

/** A row of numbers, for example 0 to 7 training days. */
export function DayPicker({ label, value, onChange, min = 0, max = 7, hint, error }: DayPickerProps) {
  const id = useId();
  const numbers = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <Field id={id} label={label} hint={hint} error={error} group>
      <div className="day-picker" role="radiogroup" aria-labelledby={`${id}-label`}>
        {numbers.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            className="day-picker__item"
            onClick={() => onChange(n)}
          >
            <span className="num">{n}</span>
          </button>
        ))}
      </div>
    </Field>
  );
}

interface BirthDateFieldProps {
  label: string;
  /** YYYY-MM-DD, or an empty string until all three parts are chosen. */
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

interface Parts {
  y: string;
  m: string;
  d: string;
}

function partsOf(value: string): Parts {
  const [y = '', m = '', d = ''] = value.split('-');
  return { y, m: m ? String(Number(m)) : '', d: d ? String(Number(d)) : '' };
}

function SelectBox({
  label,
  value,
  onChange,
  invalid,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  children: ReactNode;
}) {
  return (
    <div className="select-wrap" data-invalid={invalid ? 'true' : undefined}>
      <select className="select" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{label}</option>
        {children}
      </select>
      <Icon name="chevronDown" size={18} className="select-wrap__chevron" />
    </div>
  );
}

/**
 * Day, month and year pickers. On iPhone each opens the native scroll wheel, which is much
 * faster than scrolling a calendar back thirty years.
 */
export function BirthDateField({ label, value, onChange, error }: BirthDateFieldProps) {
  const id = useId();
  const [parts, setParts] = useState<Parts>(() => partsOf(value));

  useEffect(() => {
    if (value) setParts(partsOf(value));
  }, [value]);

  const update = (next: Parts) => {
    setParts(next);
    onChange(next.y && next.m && next.d ? `${next.y}-${pad2(Number(next.m))}-${pad2(Number(next.d))}` : '');
  };

  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 87 }, (_, i) => thisYear - 14 - i);
  const invalid = Boolean(error);

  return (
    <Field id={id} label={label} error={error} group>
      <div className="date-row" role="group" aria-labelledby={`${id}-label`}>
        <SelectBox label={he.fields.day} value={parts.d} invalid={invalid} onChange={(d) => update({ ...parts, d })}>
          {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={String(n)}>
              {n}
            </option>
          ))}
        </SelectBox>
        <SelectBox label={he.fields.month} value={parts.m} invalid={invalid} onChange={(m) => update({ ...parts, m })}>
          {he.months.map((name, i) => (
            <option key={name} value={String(i + 1)}>
              {name}
            </option>
          ))}
        </SelectBox>
        <SelectBox label={he.fields.year} value={parts.y} invalid={invalid} onChange={(y) => update({ ...parts, y })}>
          {years.map((year) => (
            <option key={year} value={String(year)}>
              {year}
            </option>
          ))}
        </SelectBox>
      </div>
    </Field>
  );
}
