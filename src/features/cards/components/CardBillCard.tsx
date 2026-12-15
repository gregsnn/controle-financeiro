import { useEffect, useRef, useState } from 'react';
import {
  applyMoneyMaskPreservingCaret,
  formatMoneyInput,
  parseMoneyInput,
} from '../../../shared/lib/format/moneyInput';
import { formatBRL } from '../../../shared/lib/format/currency';
import { formatDayMonth, formatMonthName } from '../../../shared/lib/format/intl';
import { normalizeCardName } from '../../../shared/lib/i18n';
import type { CardCycleBill } from '../../../shared/selectors/cardCycle';
import type { CardProjection } from '../../../shared/state/selectors';
import { PaidStatus } from '../../../shared/ui/crud/PaidStatus';
import { t } from '../i18n';
import { CardFaceContent, faceStyle, hasAccent } from '../../../shared/ui/cardFace/CardFaceView';
import {
  billLabel,
  billNote,
  billShownValue,
  billStatusText,
  dayDiff,
  faceModel,
} from '../../../shared/ui/cardFace/faceModel';
import { ClosingDayPrompt } from './ClosingDayPrompt';

interface CardBillCardProps {
  projection: CardProjection;
  /** Hoje de verdade: "fecha em N dias" e o progresso do ciclo contam a partir dele. */
  today: string;
  /** Mês visto: decide se o vencimento precisa dizer o mês. */
  viewMonth: string;
  /** Abre já com os detalhes (vindo de um clique na fatura em Hoje, TELAS-12). */
  defaultOpen?: boolean;
  deleteReason?: string;
  /** Marca ou desmarca a fatura de um ciclo (o mostrado ou um anterior). */
  onTogglePaid: (entry: CardCycleBill, paid: boolean) => void;
  onSaveClosingDay: (day: number) => void;
  onSetManual: (amount: number | null) => void;
  onEdit: () => void;
  onDelete: () => void;
}

const dayNumber = (date: string) => Number(date.slice(8, 10));

/** "Paguei a fatura de dezembro": o mês em que a fatura vence (glossário, USO-03). */
function payLabel(cycle: { dueDate: string | null; end: string }) {
  return t('bill.markPaid', { month: formatMonthName((cycle.dueDate ?? cycle.end).slice(0, 7)) });
}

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
  defaultOpen = false,
  deleteReason,
  onTogglePaid,
  onSaveClosingDay,
  onSetManual,
  onEdit,
  onDelete,
}: CardBillCardProps) {
  const { card, cycle, bill, status, earlier } = projection;
  const name = normalizeCardName(card.name);
  const [manualInput, setManualInput] = useState(
    formatMoneyInput(bill.manual, { hideNonPositive: true })
  );
  const articleRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (defaultOpen) articleRef.current?.scrollIntoView?.({ block: 'start' });
  }, [defaultOpen]);
  const cycleLength = dayDiff(cycle.start, cycle.end) + 1;
  const elapsed = Math.min(cycleLength, Math.max(0, dayDiff(cycle.start, today) + 1));
  const dueSameMonth = cycle.dueDate?.slice(0, 7) === viewMonth;
  const missing = bill.manual !== null ? bill.manual - bill.launched : 0;
  const headingId = `card-${card.id}`;
  const model = faceModel({ cycle, bill, status, earlier, today, viewMonth });

  return (
    <article
      ref={articleRef}
      className="ccard"
      aria-labelledby={headingId}
      style={faceStyle(card.color, card.name)}
    >
      <details className="ccard-panel" open={defaultOpen || undefined}>
        <summary className={`cface${hasAccent(card.color, card.name) ? ' has-accent' : ''}`}>
          <CardFaceContent name={name} headingId={headingId} model={model} opens="down" />
        </summary>

        <div className="ccard-body">
          {earlier.map((entry) => (
            <EarlierBill
              key={entry.cycle.end}
              entry={entry}
              name={name}
              today={today}
              onTogglePaid={(paid) => onTogglePaid(entry, paid)}
            />
          ))}
          {model.which === 'earlier' ? (
            <p className="cap num ccard-next">
              {t('panel.next', {
                label: billLabel(cycle, status),
                amount: formatBRL(billShownValue(status)),
                closes: cycle.closingDate
                  ? t('bill.closesValue', {
                      day: dayNumber(cycle.closingDate),
                      when: closesWhen(cycle.closingDate, today),
                    })
                  : t('pay.closesUnknown'),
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
          {bill.manual !== null ? (
            <p className="cap num">
              {t('bill.manual', { amount: formatBRL(bill.manual) })}{' '}
              {missing > 0.005 ? t('bill.missing', { amount: formatBRL(missing) }) : null}
              {status.launchedAboveInformed > 0
                ? t('bill.aboveInformed', {
                    amount: formatBRL(status.launchedAboveInformed),
                    launched: formatBRL(bill.launched),
                  })
                : null}
            </p>
          ) : null}
          {status.paidAmount !== null && status.afterPayment > 0 ? (
            <p className="cap num ccard-after" role="note">
              {t('bill.afterPayment', {
                paid: formatBRL(status.paidAmount),
                after: formatBRL(status.afterPayment),
              })}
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

          {status.state !== 'beforeCard' ? (
            <div className="ccard-acts">
              <PaidStatus
                paid={status.state === 'paid'}
                paidLabel={t('bill.paid')}
                todoLabel={status.state === 'open' ? t('bill.markPaidEarly') : payLabel(cycle)}
                name={name}
                onChange={(paid) => onTogglePaid({ cycle, bill, status }, paid)}
              />
            </div>
          ) : (
            <p className="cap">{t('bill.beforeCard')}</p>
          )}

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
                aria-describedby={`${headingId}-manual-hint`}
              />
            </label>
            <p className="cap ccard-manual-hint" id={`${headingId}-manual-hint`}>
              {t('bill.manualHint')}
            </p>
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

/** Fatura de um ciclo anterior (fechada, vencida ou paga neste mês), com o "Marcar como paga". */
function EarlierBill({
  entry,
  name,
  today,
  onTogglePaid,
}: {
  entry: CardCycleBill;
  name: string;
  today: string;
  onTogglePaid: (paid: boolean) => void;
}) {
  const { cycle, bill, status } = entry;
  const title = cycle.needsClosingDay
    ? billLabel(cycle, status)
    : t('closed.title', { date: formatDayMonth(cycle.end) });
  const badge = billStatusText(cycle, status, today);
  const note = billNote(status);
  return (
    <section className={`ccard-closed ${badge.tone}`} aria-label={title}>
      <p className="cap">
        {title}
        {cycle.dueDate
          ? `, ${t(cycle.dueDate < today ? 'closed.dueWas' : 'closed.due', { date: formatDayMonth(cycle.dueDate) })}`
          : ''}
        : <span className="num">{formatBRL(billShownValue(status))}</span>{' '}
        <span className={`ccard-badge ${badge.tone}`}>{badge.text}</span>
      </p>
      {note ? <p className="cap num">{note}</p> : null}
      <PaidStatus
        paid={status.state === 'paid'}
        paidLabel={t('bill.paid')}
        todoLabel={payLabel(cycle)}
        name={`${name}, ${title}`}
        onChange={onTogglePaid}
      />
      {bill.items.length > 0 ? (
        <details className="ccard-more">
          <summary>{t('closed.items')}</summary>
          <ul className="ccard-items">
            {bill.items.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <span>{item.name}</span>
                <span className="num">{formatBRL(item.amount)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
