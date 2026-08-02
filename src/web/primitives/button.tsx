// Theme-neutral Button primitive — a real <button>, styled ONLY via semantic tokens (contract.css).

import type { ButtonHTMLAttributes } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'quiet';
}

export function Button({ variant, children, type, ...rest }: ButtonProps) {
  return (
    <button className="fx-button" data-variant={variant} type={type ?? 'button'} {...rest}>
      {children}
    </button>
  );
}
