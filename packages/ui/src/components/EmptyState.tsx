import type { ReactNode } from 'react';
import { Button } from './Button';

type EmptyStateProps = { icon?: ReactNode; title: string; description: string; actionLabel?: string; onAction?: () => void };

export function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <section className="orbit-empty">
      {icon && <div className="orbit-empty__icon">{icon}</div>}
      <h2>{title}</h2>
      <p>{description}</p>
      {actionLabel && <Button variant="secondary" onClick={onAction}>{actionLabel}</Button>}
    </section>
  );
}
