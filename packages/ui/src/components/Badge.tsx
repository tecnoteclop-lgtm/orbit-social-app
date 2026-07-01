import type { HTMLAttributes } from 'react';
import type { OrbitTone } from '../tokens';

type BadgeProps = HTMLAttributes<HTMLSpanElement> & { tone?: OrbitTone };

export function Badge({ tone = 'neutral', className = '', children, ...props }: BadgeProps) {
  return <span className={['orbit-badge', `orbit-badge--${tone}`, className].filter(Boolean).join(' ')} {...props}>{children}</span>;
}
