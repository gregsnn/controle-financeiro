import type { VariableExpense } from '../../../../shared/domain/types';
import { formatMoney } from '../../../../shared/lib/utils';
import { CATEGORY_LABELS } from '../../../../shared/ui/constants';
import { RowActions } from '../../../../shared/ui/crud/RowActions';
import { formatExpenseDate, variablePaymentLabel } from './variableExpenseForm';

interface VariableExpenseRowProps {
  item: VariableExpense;
  cardLabelMap: Record<string, string>;
  onTogglePaid: (id: string, paid: boolean) => void | Promise<void>;
  onEdit: (item: VariableExpense) => void;
  onDelete: (item: VariableExpense) => void;
}

function PaidToggle({
  item,
  ariaLabel,
  onTogglePaid,
}: Pick<VariableExpenseRowProps, 'item' | 'onTogglePaid'> & { ariaLabel: string }) {
  const label = item.paid ? 'Pago' : 'Pendente';
  return (
    <label className={`table-status-toggle ${item.paid ? 'paid' : 'pending'}`}>
      <input
        type="checkbox"
        checked={item.paid}
        onChange={(event) => onTogglePaid(item.id, event.target.checked)}
        aria-label={ariaLabel}
      />
      <span>{label}</span>
    </label>
  );
}

/** Linha da tabela de variáveis, com o card de detalhes usado no mobile. */
export function VariableExpenseRow({
  item,
  cardLabelMap,
  onTogglePaid,
  onEdit,
  onDelete,
}: VariableExpenseRowProps) {
  const paymentLabel = variablePaymentLabel(item, cardLabelMap);
  const categoryLabel = CATEGORY_LABELS[item.category] || item.category.toUpperCase();

  return (
    <tr>
      <td>
        <span className="desktop-cell-value">{item.name}</span>
        <div className="mobile-finance-item">
          <div className="mobile-finance-main">
            <div>
              <strong>{item.name}</strong>
              <span>
                {formatExpenseDate(item.date, 'Sem data')} · {item.paid ? 'Pago' : 'Pendente'}
              </span>
            </div>
            <p>{formatMoney(item.amount)}</p>
          </div>
          <details className="mobile-finance-details">
            <summary>Detalhes</summary>
            <dl>
              <div>
                <dt>Categoria</dt>
                <dd>{categoryLabel}</dd>
              </div>
              <div>
                <dt>Pagamento</dt>
                <dd>{paymentLabel}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <PaidToggle
                    item={item}
                    onTogglePaid={onTogglePaid}
                    ariaLabel={`Marcar ${item.name} como pago pelo card mobile`}
                  />
                </dd>
              </div>
            </dl>
            <RowActions
              onEdit={() => onEdit(item)}
              onDelete={() => onDelete(item)}
              ariaContext={`${item.name} pelo card mobile`}
            />
          </details>
        </div>
      </td>
      <td>{categoryLabel}</td>
      <td>{paymentLabel}</td>
      <td>{formatExpenseDate(item.date, '-')}</td>
      <td className="variable-expense-value">{formatMoney(item.amount)}</td>
      <td>
        <PaidToggle
          item={item}
          onTogglePaid={onTogglePaid}
          ariaLabel={`Marcar ${item.name} como pago`}
        />
      </td>
      <td>
        <RowActions onEdit={() => onEdit(item)} onDelete={() => onDelete(item)} />
      </td>
    </tr>
  );
}
