// Theme-neutral TextInput primitive — label-associated via useId; a controlled single-line input.

import { useId } from 'react';

export interface TextInputProps {
  label: string;
  value: string;
  onChange(value: string): void;
  placeholder?: string;
  disabled?: boolean;
}

export function TextInput({ label, value, onChange, placeholder, disabled }: TextInputProps) {
  const id = useId();
  return (
    <div className="fx-text-input">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
