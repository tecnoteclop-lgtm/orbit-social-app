import type { HTMLAttributes, ReactNode } from 'react';

type CardProps = HTMLAttributes<HTMLElement> & {
  title?: string;
  eyebrow?: string;
  actions?: ReactNode;
  padded?: boolean;
};

export function Card({ title, eyebrow, actions, padded = true, className = '', children, ...props }: CardProps) {
  return (
    <section className={['orbit-card', padded ? 'orbit-card--padded' : '', className].filter(Boolean).join(' ')} {...props}>
      {(title || eyebrow || actions) && (
        <header className="orbit-card__header">
          <div>
            {eyebrow && <p className="orbit-eyebrow">{eyebrow}</p>}
            {title && <h2>{title}</h2>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}
