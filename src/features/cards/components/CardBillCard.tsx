import { useState } from 'react';
import {
  applyMoneyMaskPreservingCaret,
  formatMoneyInput,
  parseMoneyInput,
} from '../../../shared/lib/format/moneyInput';
import { formatBRL } from '../../../shared/lib/format/currency';
import { formatDayMonth, formatMonthName } from '../../../shared/lib/format/intl';
import { cardFace } from '../../../shared/lib/bankColors';
import { normalizeCardName } from '../../../shared/lib/i18n';
import type { CardProjection } from '../../../shared/state/selectors';
import { PaidStatus } from '../../../shared/ui/crud/PaidStatus';
import { t } from '../i18n';
import { faceModel, dayDiff } from './cardFaceModel';
import { ClosingDayPrompt } from './ClosingDayPrompt';

interface CardBillCardProps {
  projection: CardProjection;
  /** Hoje de verdade: "fecha em N dias" e o progresso do ciclo contam a partir dele. */
  today: string;
  /** Mês visto: decide se o vencimento precisa dizer o mês. */
  viewMonth: string;
  paid: boolean;
  /** Fatura fechada no mês (se houver) já paga. */
  closedPaid: boolean;
  deleteReason?: string;
  onTogglePaid: (paid: boolean) => void;
  onToggleClosedPaid: (paid: boolean) => void;
  onSaveClosingDay: (day: number) => void;
  onSetManual: (amount: number | null) => void;
  onEdit: () => void;
  onDelete: () => void;
}

const dayNumber = (date: string) => Number(date.slice(8, 10));

function closesWhen(closingDate: string, today: string) {
  const days = dayDiff(today, closingDate);
  if (days < 0) return t('bill.closed');
  if (days === 0) return t('bill.closesToday');
  if (days === 1) return t('bill.closesTomorrow');
  return t('bill.closesIn', { days });
}

/**
 * Cartão na cor do banco: a face compacta mostra a fatura mais urgente (a fechada ainda
 * não paga, senão a do ciclo aberto) e abre os detalhes, lançamentos e ações.
 */
export function CardBillCard({
  projection,
  today,
  viewMonth,
  paid,
  closedPaid,
  deleteReason,
  onTogglePaid,
  onToggleClosedPaid,
  onSaveClosingDay,
  onSetManual,
  onEdit,
  onDelete,
}: CardBillCardProps) {
  const { card, cycle, bill, closed } = projection;
  const name = normalizeCardName(card.name);
  const [manualInput, setManualInput] = useState(
    formatMoneyInput(bill.manual, { hideNonPositive: true })
  );
  const cycleLength = dayDiff(cycle.start, cycle.end) + 1;
  const elapsed = Math.min(cycleLength, Math.max(0, dayDiff(cycle.start, today) + 1));
  const dueSameMonth = cycle.dueDate?.slice(0, 7) === viewMonth;
  const missing = bill.manual !== null ? bill.manual - bill.launched : 0;
  const headingId = `card-${card.id}`;
  const model = faceModel({ cycle, bill, closed, paid, closedPaid, today, viewMonth });
  const face = cardFace(card.color, card.name);
  const faceStyle = {
    '--face': face.face,
    ...(face.accent ? { '--face-accent': face.accent } : {}),
  } as React.CSSProperties;

  return (
    <article className="ccard" aria-labelledby={headingId} style={faceStyle}>
      <details className="ccard-panel">
        <summary className={`cface${face.accent ? ' has-accent' : ''}`}>
          <span className="cface-top">
            <h3 id={headingId}>{name}</h3>
            <span className={`cface-status ${model.tone}`}>{model.status}</span>
          </span>
          <span className="cface-mid">
            <span className="cface-label">{model.label}</span>
            <span className="cface-value num">{formatBRL(model.value)}</span>
          </span>
          {model.launchedShare !== null ? (
            <span className="cface-foot">
              <span
                className="cface-meter"
                role="img"
                aria-label={t('face.launchedMeter', {
                  launched: formatBRL(model.bill.launched),
                  informed: formatBRL(model.value),
                })}
              >
                <i style={{ width: `${Math.max(2, model.launchedShare * 100)}%` }}></i>
              </span>
              <span className="cface-dates num">
                {t('face.launchedHere', { amount: formatBRL(model.bill.launched) })}
                {model.dates ? ` · ${model.dates}` : ''}
              </span>
            </span>
          ) : (
            <span className="cface-foot">
              <span className="cface-dates">{model.dates}</span>
            </span>
          )}
        </summary>

        <div className="ccard-body">
          {model.which === 'closed' ? (
            <p className="cap num ccard-next">
              {t('panel.next', {
                amount: formatBRL(bill.launched),
                closes: cycle.closingDate
                  ? t('bill.closesValue', {
                      day: dayNumber(cycle.closingDate),
                      when: closesWhen(cycle.closingDate, today),
                    })
                  : t('bill.closesUnknown'),
              })}
            </p>
          ) : null}
          {!cycle.needsClosingDay ? (
            <>
              <div className="meter" aria-hidden="true">
                <i style={{ width: `${(elapsed / cycleLength) * 100}%` }}></i>
              </div>
              <p className="cap">
                {t('bill.cycle', {
                  start: formatDayMonth(cycle.start),
                  end: formatDayMonth(cycle.end),
                  elapsed,
                  length: cycleLength,
                })}
              </p>
            </>
          ) : null}
          {cycle.needsClosingDay ? (
            <p className="cap ccard-month">
              {t('bill.cycleMonth', { month: formatMonthName(cycle.start.slice(0, 7)) })}
            </p>
          ) : null}
          {closed ? (
            <section
              className="ccard-closed"
              aria-label={t('closed.title', { date: formatDayMonth(closed.cycle.end) })}
            >
              <p className="cap">
                {t('closed.title', { date: formatDayMonth(closed.cycle.end) })}
                {closed.cycle.dueDate
                  ? `, ${t('closed.due', { date: formatDayMonth(closed.cycle.dueDate) })}`
                  : ''}
                :{' '}
                <span className="num">{formatBRL(closed.bill.manual ?? closed.bill.launched)}</span>
              </p>
              <PaidStatus
                paid={closedPaid}
                paidLabel={t('bill.paid')}
                todoLabel={t('bill.markPaid')}
                name={`${name}, ${t('closed.title', { date: formatDayMonth(closed.cycle.end) })}`}
                onChange={onToggleClosedPaid}
              />
              {closed.bill.items.length > 0 ? (
                <details className="ccard-more">
                  <summary>{t('closed.items')}</summary>
                  <ul className="ccard-items">
                    {closed.bill.items.map((item) => (
                      <li key={`${item.kind}-${item.id}`}>
                        <span>{item.name}</span>
                        <span className="num">{formatBRL(item.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </section>
          ) : null}
          {bill.manual !== null ? (
            <p className="cap num">
              {t('bill.manual', { amount: formatBRL(bill.manual) })}{' '}
              {missing > 0.005 ? t('bill.missing', { amount: formatBRL(missing) }) : null}
            </p>
          ) : null}

          <dl className="dates">
            <div>
              <dt>{t('bill.closes')}</dt>
              <dd>
                {cycle.closingDate
                  ? t('bill.closesValue', {
                      day: dayNumber(cycle.closingDate),
                      when: closesWhen(cycle.closingDate, today),
                    })
                  : t('bill.closesUnknown')}
              </dd>
            </div>
            <div>
              <dt>{t('bill.due')}</dt>
              <dd>
                {cycle.dueDate
                  ? dueSameMonth
                    ? t('bill.dueValue', { day: dayNumber(cycle.dueDate) })
                    : t('bill.dueValueMonth', {
                        day: dayNumber(cycle.dueDate),
                        month: formatMonthName(cycle.dueDate.slice(0, 7)),
                      })
                  : t('bill.dueUnknown')}
              </dd>
            </div>
          </dl>

          <div className="ccard-acts">
            <PaidStatus
              paid={paid}
              paidLabel={t('bill.paid')}
              todoLabel={t('bill.markPaid')}
              name={name}
              onChange={onTogglePaid}
            />
          </div>

          <section className="ccard-more" aria-label={t('face.details')}>
            <h4 className="ccard-items-title">
              {bill.items.length === 1
                ? t('bill.itemsOne')
                : t('bill.items', { count: bill.items.length })}
            </h4>
            {bill.items.length > 0 ? (
              <ul className="ccard-items">
                {bill.items.map((item) => (
                  <li key={`${item.kind}-${item.id}`}>
                    <span>
                      {item.name}
                      {item.kind === 'installment' ? `, ${t('bill.itemInstallment')}` : ''}
                      {item.kind === 'fixed' ? `, ${t('bill.itemFixed')}` : ''}
                    </span>
                    <span className="num">{formatBRL(item.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <label className="field ccard-manual">
              <span>{t('bill.manualField')}</span>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={manualInput}
                onChange={(event) => setManualInput(applyMoneyMaskPreservingCaret(event.target))}
                onBlur={() => {
                  // Só grava se o valor mudou: sair do campo sem editar não cria fatura.
                  const next = parseMoneyInput(manualInput, { allowZero: false });
                  if (next !== bill.manual) onSetManual(next);
                }}
              />
            </label>
            <div className="ccard-edit">
              <button type="button" className="btn btn-ghost" onClick={onEdit}>
                {t('bill.edit')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={onDelete}
                disabled={Boolean(deleteReason)}
                aria-describedby={deleteReason ? `${headingId}-blocked` : undefined}
              >
                {t('bill.delete')}
              </button>
            </div>
            {deleteReason ? (
              <p className="cap" id={`${headingId}-blocked`}>
                {t('bill.deleteBlocked', { reason: deleteReason })}
              </p>
            ) : null}
          </section>
        </div>
      </details>
      {cycle.needsClosingDay ? (
        <ClosingDayPrompt cardName={name} onSave={onSaveClosingDay} />
      ) : null}
    </article>
  );
}
