import { Pencil, Trash2 } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { CardBillItem } from '../../../shared/domain/types';
import { applyMoneyMaskPreservingCaret } from '../../../shared/lib/format/moneyInput';
import { useInlineBillEditor } from '../hooks/useInlineBillEditor';

interface BillCardProps {
  card: CardBillItem;
  displayName: string;
  value: string;
  onChange: (value: string) => void;
  onDelete: () => void;
  onEdit: () => void;
  deleteReason?: string;
}

function cardStyle(color?: string): CSSProperties {
  if (!color) return {};
  const style: CSSProperties & Record<string, string | undefined> = {
    border: `1px solid color-mix(in srgb, ${color} 75%, #0b2b57 20%)`,
  };
  style['--bill-card-color'] = color;
  return style;
}

/** Card de um cartão com a fatura do mês editável no próprio card. */
export function BillCard({
  card,
  displayName,
  value,
  onChange,
  onDelete,
  onEdit,
  deleteReason,
}: BillCardProps) {
  const editor = useInlineBillEditor(value, onChange);
  const { isEditing, hasValue } = editor;
  const displayValue = value.replace(/^R\$\s*/, '');

  return (
    <div
      className={`bill-card ${hasValue ? 'bill-card--has-value' : 'bill-card--empty'} ${
        deleteReason ? 'bill-card--locked' : ''
      }`}
      style={cardStyle(card.color)}
    >
      <div className="bill-card-top">
        <button
          type="button"
          className="bill-card-name-btn"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          aria-label={`Editar cartão ${displayName}`}
          title={`Editar cartão ${displayName}`}
        >
          <span className="bill-card-name">{displayName}</span>
          <Pencil size={11} strokeWidth={2.4} aria-hidden />
        </button>
        <div className="bill-card-actions">
          {deleteReason ? (
            <span className="bill-card-status">EM USO</span>
          ) : (
            <button
              type="button"
              className="bill-card-delete"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              aria-label={`Apagar cartão ${displayName}`}
              title={`Apagar cartão ${displayName}`}
            >
              <Trash2 size={11} strokeWidth={2} aria-hidden />
              <span className="btn-label">Excluir</span>
            </button>
          )}
        </div>
      </div>

      <div className="bill-card-divider" />

      <div className="bill-card-bottom">
        <span className="bill-card-label">FATURA</span>
        {card.dueDay && !card.closingDay ? (
          <span className="bill-card-due">Vence dia {card.dueDay}</span>
        ) : null}
        {card.closingDay ? (
          <span className="bill-card-due">Fecha dia {card.closingDay}</span>
        ) : null}
      </div>

      <div className={`bill-display${isEditing ? ' editing' : ''}`}>
        <span className="bill-currency">R$</span>
        <p
          className="bill-card-value"
          onPointerDown={(e) => {
            if (hasValue) e.preventDefault();
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (!isEditing && hasValue) editor.startEditing();
          }}
          style={{ cursor: hasValue && !isEditing ? 'pointer' : 'default' }}
        >
          {displayValue}
        </p>
        {!hasValue && !isEditing && (
          <button
            type="button"
            className="bill-card-add-value"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              editor.startEditing();
            }}
          >
            + Incluir fatura
          </button>
        )}
        <div
          ref={editor.inputShellRef}
          className={`bill-input-shell${isEditing ? ' visible' : ''}`}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <input
            ref={editor.inputRef}
            className="bill-card-input"
            type="text"
            value={editor.inputValue}
            onChange={(e) => editor.setInputValue(applyMoneyMaskPreservingCaret(e.target))}
            onBlur={editor.commit}
            onKeyDown={editor.handleKeyDown}
            inputMode="decimal"
            autoComplete="off"
            aria-label={`Valor da fatura ${displayName}`}
            placeholder="0,00"
          />
        </div>
      </div>
    </div>
  );
}
