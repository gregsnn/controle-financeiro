import type { FormEvent, ReactNode } from 'react';
import { RuleModal } from '../modals';
import type { CrudMode } from './useEntityCrud';

export interface EntityModalLabels {
  create: { title: string; submitLabel: string };
  edit: { title: string; submitLabel: string };
}

interface EntityFormModalProps {
  open: boolean;
  mode: CrudMode;
  labels: EntityModalLabels;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** Pendência do último envio recusado, anunciada junto dos botões. */
  error?: string | null;
  children: ReactNode;
  tone?: 'receita';
  icon?: ReactNode;
}

/** Modal de formulário com título e botão conforme o modo (novo/editar). */
export function EntityFormModal({
  open,
  mode,
  labels,
  onClose,
  onSubmit,
  error = null,
  children,
  tone,
  icon,
}: EntityFormModalProps) {
  return (
    <RuleModal
      open={open}
      title={labels[mode].title}
      submitLabel={labels[mode].submitLabel}
      onClose={onClose}
      onSubmit={onSubmit}
      error={error}
      tone={tone}
      icon={icon}
    >
      {children}
    </RuleModal>
  );
}
