import { randomRng, rollSum, type Die } from '@waymark/rules';
import { useId, useState } from 'react';

export interface RollSpec {
  count: number;
  sides: Die;
  plus?: number;
}

export const notation = (s: RollSpec) =>
  `${s.count === 1 ? '' : s.count}d${s.sides}${s.plus ? `+${s.plus}` : ''}`;
export const minOf = (s: RollSpec) => s.count + (s.plus ?? 0);
export const maxOf = (s: RollSpec) => s.count * s.sides + (s.plus ?? 0);

interface Props {
  label: string;
  spec: RollSpec;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  hint?: string;
  /** If given, having the app roll sends the roll at once: one tap, not two. */
  onRolled?: (value: number) => void;
}

/**
 * One roll, two ways: tap to have the app roll, or type in what your own
 * dice showed. Every roll in the app goes through this.
 */
export function RollInput({ label, spec, value, onChange, hint, onRolled }: Props) {
  const id = useId();
  const min = minOf(spec);
  const max = maxOf(spec);
  // What is being typed is kept as typed. On the way to "12" the box holds "1",
  // which 3d6 cannot roll; it must not be wiped before the 2 arrives.
  const [typed, setTyped] = useState<string>();
  const [left, setLeft] = useState(false);
  const possible = (text: string) => {
    const n = Number(text);
    return text !== '' && Number.isInteger(n) && n >= min && n <= max;
  };
  const current =
    typed !== undefined && (possible(typed) ? Number(typed) === value : value === undefined);
  const shown = current ? typed : (value ?? '');
  const wrong = left && shown !== '' && !possible(String(shown));
  return (
    <div className="roll">
      <label htmlFor={id} className="roll-label">
        {label} <span className="dice-tag">{notation(spec)}</span>
      </label>
      {hint && <p className="hint">{hint}</p>}
      <div className="roll-row">
        <button
          type="button"
          className={onRolled ? 'button primary' : 'button small'}
          onClick={() => {
            setTyped(undefined);
            const rolled = rollSum(spec.count, spec.sides, randomRng).total + (spec.plus ?? 0);
            if (onRolled) onRolled(rolled);
            else onChange(rolled);
          }}
        >
          Roll for me
        </button>
        <span className="or">or</span>
        <input
          id={id}
          className="number"
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          placeholder={`${min}–${max}`}
          value={shown}
          aria-invalid={wrong || undefined}
          onBlur={() => setLeft(true)}
          onChange={(event) => {
            const text = event.target.value;
            setTyped(text);
            setLeft(false);
            onChange(possible(text) ? Number(text) : undefined);
          }}
          aria-describedby={`${id}-range`}
        />
        <span id={`${id}-range`} className="sr-only">
          Enter a number from {min} to {max}
        </span>
      </div>
      {wrong && (
        <p className="error" role="alert">
          {notation(spec)} can only come to {min} to {max}.
        </p>
      )}
    </div>
  );
}
