import type { InputHTMLAttributes, ReactNode } from 'react';

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: ReactNode;
};

export function Input({ label, hint, error, leftIcon, className = '', id, ...props }: InputProps) {
  const inputId = id ?? `orbit-input-${String(label ?? props.name ?? 'field').toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <label className={['orbit-field', className].filter(Boolean).join(' ')} htmlFor={inputId}>
      {label && <span className="orbit-field__label">{label}</span>}
      <span className={['orbit-input-shell', error ? 'orbit-input-shell--error' : ''].filter(Boolean).join(' ')}>
        {leftIcon}
        <input id={inputId} {...props} />
      </span>
      {(hint || error) && <span className={error ? 'orbit-field__error' : 'orbit-field__hint'}>{error ?? hint}</span>}
    </label>
  );
}
