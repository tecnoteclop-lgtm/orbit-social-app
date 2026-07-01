import type { OrbitTone } from '../tokens';

type ToastProps = { tone?: OrbitTone; title: string; message?: string };

export function Toast({ tone = 'neutral', title, message }: ToastProps) {
  return (
    <div className={['orbit-toast', `orbit-toast--${tone}`].join(' ')} role="status">
      <strong>{title}</strong>
      {message && <span>{message}</span>}
    </div>
  );
}
