import React, { useState, useEffect } from 'react';

interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number | undefined | null;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  defaultValue?: number;
  allowDecimal?: boolean;
}

/**
 * Number input that lets users freely clear/delete the default number before typing a new one,
 * normalizing back to bounds/default only when blurring out of an empty field.
 */
export default function NumericInput({
  value,
  onChange,
  min,
  max,
  defaultValue,
  allowDecimal = false,
  onBlur,
  onFocus,
  ...rest
}: NumericInputProps) {
  const formatVal = (v: number | undefined | null) =>
    v === undefined || v === null || Number.isNaN(v) ? '' : String(v);

  const [text, setText] = useState<string>(() => formatVal(value));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setText(formatVal(value));
    }
  }, [value, isFocused]);

  const clampValue = (num: number): number => {
    let next = num;
    if (typeof min === 'number' && next < min) next = min;
    if (typeof max === 'number' && next > max) next = max;
    return next;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setText(raw);

    if (raw.trim() === '' || raw === '-') {
      return;
    }

    const parsed = allowDecimal ? parseFloat(raw) : parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      onChange(parsed);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(false);
    const trimmed = text.trim();
    if (trimmed === '' || trimmed === '-') {
      const fallback = defaultValue ?? min ?? 0;
      const clamped = clampValue(fallback);
      setText(String(clamped));
      onChange(clamped);
    } else {
      const parsed = allowDecimal ? parseFloat(trimmed) : parseInt(trimmed, 10);
      if (Number.isNaN(parsed)) {
        const fallback = defaultValue ?? min ?? 0;
        const clamped = clampValue(fallback);
        setText(String(clamped));
        onChange(clamped);
      } else {
        const clamped = clampValue(parsed);
        setText(String(clamped));
        onChange(clamped);
      }
    }
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="number"
      min={min}
      max={max}
      value={text}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
    />
  );
}
