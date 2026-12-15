import type { ReactNode } from 'react';
import { Icon } from '../icons/Icon';

interface PageHeadProps {
  title: ReactNode;
  /** Linha de resumo sob o título (total do mês, a pagar…). */
  subtitle?: ReactNode;
  /** Botão de criar, à direita do título (ver `AddButton`). */
  action?: ReactNode;
  className?: string;
  /** Id do título, para seções que se rotulam por ele. */
  titleId?: string;
}

/**
 * Cabeçalho de tela (TELAS-21): título, resumo e, à direita, o botão de criar, com a mesma
 * aparência e a mesma posição em Lançamentos, Contas do mês e Cartões.
 */
export function PageHead({ title, subtitle, action, className, titleId }: PageHeadProps) {
  return (
    <div className={className ? `pagehead ${className}` : 'pagehead'}>
      <div className="pagehead-text">
        <h2 id={titleId}>{title}</h2>
        {subtitle ? <p className="num">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

interface AddButtonProps {
  /** Rótulo completo ("Adicionar cartão"), também lido pelo leitor de tela. */
  label: string;
  onClick: () => void;
  /** Abre uma escolha (lista de tipos) em vez de um formulário. */
  hasPopup?: 'dialog';
}

/** "+ Adicionar …": o botão de criar de toda tela, no cabeçalho. */
export function AddButton({ label, onClick, hasPopup }: AddButtonProps) {
  return (
    <button
      type="button"
      className="btn btn-soft page-add"
      onClick={onClick}
      aria-haspopup={hasPopup}
    >
      <Icon name="plus" />
      {label}
    </button>
  );
}
