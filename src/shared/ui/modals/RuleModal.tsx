import { FormEvent, ReactNode } from 'react';
import { ModalShell } from './ModalShell';

interface RuleModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  submitLabel: string;
  /** Pendência do último envio recusado. */
  error?: string | null;
  children: ReactNode;
  tone?: 'receita';
  icon?: ReactNode;
}

export function RuleModal({
  open,
  title,
  onClose,
  onSubmit,
  submitLabel,
  error = null,
  children,
  tone,
  icon,
}: RuleModalProps) {
  return (
    <ModalShell open={open} title={title} onClose={onClose} tone={tone} icon={icon}>
      <form className="modal-form" onSubmit={onSubmit} noValidate>
        {children}
        <p className="form-error" role="alert">
          {error ?? ''}
        </p>
        <div className="factions">
          <button className="btn-save" type="submit">
            {submitLabel}
          </button>
          <button className="btn-cancel" type="button" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
