import type { ReactNode } from 'react';
import { Button } from './Button';

type ModalProps = {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  action?: ReactNode;
};

export function Modal({ open, title, description, children, onClose, action }: ModalProps) {
  if (!open) return null;
  return (
    <div className="orbit-modal" role="dialog" aria-modal="true" aria-labelledby="orbit-modal-title">
      <button className="orbit-modal__backdrop" aria-label="Modalı kapat" onClick={onClose} />
      <section className="orbit-modal__panel">
        <header>
          <div>
            <h2 id="orbit-modal-title">{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <Button variant="ghost" onClick={onClose}>Kapat</Button>
        </header>
        <div className="orbit-modal__body">{children}</div>
        {action && <footer>{action}</footer>}
      </section>
    </div>
  );
}
