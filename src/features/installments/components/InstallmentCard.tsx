import type { InstallmentItem } from '../../../shared/domain/types';
import { formatMoney, formatStartMonth } from '../../../shared/lib/utils';
import { RowActions } from '../../../shared/ui/crud/RowActions';
import { paidAmountOf, progressOf, remainingAmountOf, totalAmountOf } from './installmentMath';

interface InstallmentCardProps {
  item: InstallmentItem;
  paid: boolean;
  cardLabel: string;
  onTogglePaid: (itemId: string, paid: boolean) => void;
  onEdit: (item: InstallmentItem) => void;
  onDelete: (item: InstallmentItem) => void;
}

/** Card de um parcelamento: valor mensal, progresso, status do mês e detalhes no mobile. */
export function InstallmentCard({
  item,
  paid,
  cardLabel,
  onTogglePaid,
  onEdit,
  onDelete,
}: InstallmentCardProps) {
  const progress = progressOf(item);
  const isNearEnd = progress >= 75;
  const paidAmount = paidAmountOf(item);
  const totalAmount = totalAmountOf(item);
  const remainingAmount = remainingAmountOf(item);

  return (
    <article className="installment-card">
      <div className="installment-card-main">
        <div className="installment-card-copy">
          <div className="installment-card-title-row">
            <h3>{item.name}</h3>
            {isNearEnd ? (
              <span className="status-badge status-badge--ok">Perto de quitar</span>
            ) : null}
          </div>
          <p>
            {cardLabel} - desde {formatStartMonth(item.startMonth)}
          </p>
        </div>
        <div className="installment-card-amount">
          <strong>
            {formatMoney(item.installmentValue)}
            <span>/mês</span>
          </strong>
          <small>
            {item.currentInstallment}/{item.totalInstallments} parcelas
          </small>
        </div>
      </div>

      <div className="installment-card-progress">
        <div className="installment-card-progress-meta">
          <span>
            {formatMoney(paidAmount)} de {formatMoney(totalAmount)} pagos
          </span>
          <span>{progress}%</span>
        </div>
        <div className="installment-progress-track">
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="installment-card-footer">
        <button
          type="button"
          className={`installment-paid-toggle ${paid ? 'paid' : 'pending'}`}
          onClick={() => onTogglePaid(item.id, !paid)}
          aria-pressed={paid}
        >
          {paid ? 'Pago' : 'Pendente'}
        </button>
        <RowActions onEdit={() => onEdit(item)} onDelete={() => onDelete(item)} />
      </div>

      <details className="mobile-installment-details">
        <summary>Detalhes</summary>
        <dl>
          <div>
            <dt>Cartão</dt>
            <dd>{cardLabel}</dd>
          </div>
          <div>
            <dt>Início</dt>
            <dd>{formatStartMonth(item.startMonth)}</dd>
          </div>
          <div>
            <dt>Total pago</dt>
            <dd>{formatMoney(paidAmount)}</dd>
          </div>
          <div>
            <dt>Total da compra</dt>
            <dd>{formatMoney(totalAmount)}</dd>
          </div>
          <div>
            <dt>Restante</dt>
            <dd>{formatMoney(remainingAmount)}</dd>
          </div>
          <div>
            <dt>Status do mês</dt>
            <dd>
              <button
                type="button"
                className={`installment-paid-toggle ${paid ? 'paid' : 'pending'}`}
                onClick={() => onTogglePaid(item.id, !paid)}
                aria-pressed={paid}
                aria-label={`${paid ? 'Pago' : 'Pendente'} ${item.name} pelo card mobile`}
              >
                {paid ? 'Pago' : 'Pendente'}
              </button>
            </dd>
          </div>
        </dl>
        <RowActions
          onEdit={() => onEdit(item)}
          onDelete={() => onDelete(item)}
          ariaContext={`${item.name} pelo card mobile`}
        />
      </details>
    </article>
  );
}
