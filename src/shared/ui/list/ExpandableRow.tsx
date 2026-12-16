import { useId, type ReactNode } from 'react';
import { Icon } from '../icons/Icon';

interface ExpandableRowProps {
  tile: ReactNode;
  title: string;
  subtitle?: ReactNode;
  /** Valor à direita, dentro da área de toque. */
  value?: ReactNode;
  /** Controle à direita, fora da área de toque principal (ex.: "Marcar como pago"). */
  trailing?: ReactNode;
  expanded: boolean;
  onToggle: () => void;
  /** Ações mostradas quando a linha está aberta. */
  children?: ReactNode;
  /** Mostra os três pontos (celular). */
  showMore?: boolean;
  selected?: boolean;
  /** Id do item na linha (`data-row-id`), para abrir e rolar até ela vindo de outra tela. */
  rowId?: string;
}

/** Linha de lista com ações à vista ao tocar (44 px ou mais em tudo). */
export function ExpandableRow({
  tile,
  title,
  subtitle,
  value,
  trailing,
  expanded,
  onToggle,
  children,
  showMore = true,
  selected = false,
  rowId,
}: ExpandableRowProps) {
  const panelId = useId();
  return (
    <>
      <div className={`row${selected ? ' sel' : ''}`} data-row-id={rowId}>
        <button
          type="button"
          className="row-main"
          aria-expanded={children ? expanded : undefined}
          aria-controls={children && expanded ? panelId : undefined}
          onClick={onToggle}
        >
          <span className="tile" aria-hidden="true">
            {tile}
          </span>
          <span className="tx">
            <b>{title}</b>
            {subtitle ? <span>{subtitle}</span> : null}
          </span>
          {value ? <span className="val num">{value}</span> : null}
          {showMore ? (
            <span className="row-more" aria-hidden="true">
              <Icon name="more" />
            </span>
          ) : null}
        </button>
        {trailing}
      </div>
      {children && expanded ? (
        <div className="rowacts" id={panelId}>
          {children}
        </div>
      ) : null}
    </>
  );
}
