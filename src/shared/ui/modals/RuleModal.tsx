import { FormEvent, ReactNode, useEffect, useId, useRef } from 'react';
import { t } from './i18n';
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

/**
 * TELAS-29: com uma pendência, o campo que recebeu o foco fica marcado como inválido e
 * ligado à mensagem (`aria-invalid` + `aria-describedby`), como na revisão do Anotar gasto.
 * Ao corrigir (a pendência some), as marcas saem.
 */
function useInvalidField(form: HTMLFormElement | null, error: string | null, errorId: string) {
  useEffect(() => {
    if (!form || !error) return undefined;
    const active = document.activeElement;
    const field =
      active instanceof HTMLElement &&
      form.contains(active) &&
      active.matches('input, select, textarea')
        ? active
        : null;
    if (!field) return undefined;
    const hadInvalid = field.getAttribute('aria-invalid');
    const hadDescribed = field.getAttribute('aria-describedby');
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', [hadDescribed, errorId].filter(Boolean).join(' '));
    return () => {
      if (hadInvalid === null) field.removeAttribute('aria-invalid');
      else field.setAttribute('aria-invalid', hadInvalid);
      if (hadDescribed === null) field.removeAttribute('aria-describedby');
      else field.setAttribute('aria-describedby', hadDescribed);
    };
  }, [form, error, errorId]);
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
  const errorId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  useInvalidField(open ? formRef.current : null, error, errorId);
  return (
    <ModalShell open={open} title={title} onClose={onClose} tone={tone} icon={icon}>
      <form className="modal-form" onSubmit={onSubmit} noValidate ref={formRef}>
        {/* O * dos obrigatórios é visual; o leitor de tela ouve "obrigatório" pelo `required`. */}
        <p className="form-required-note" aria-hidden="true">
          {t('modal.requiredNote')}
        </p>
        {children}
        <p className="form-error" role="alert" id={errorId}>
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
