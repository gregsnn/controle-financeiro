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

const dayNumber = (date: string) => Number(date.slice(8, 10));

/**
 * "Paguei a fatura de dezembro": o mês em que a fatura vence (glossário, USO-03). Duas faturas
 * com o mesmo mês ganham a data de fechamento, para não haver dois botões iguais (TELAS-10).
 */
function payLabels(cycles: Array<{ dueDate: string | null; end: string }>) {
  const months = cycles.map((cycle) => formatMonthName((cycle.dueDate ?? cycle.end).slice(0, 7)));
  return cycles.map((cycle, index) =>
    months.indexOf(months[index]) !== months.lastIndexOf(months[index])
      ? t('bill.markPaidClosed', { month: months[index], date: formatDayMonth(cycle.end) })
      : t('bill.markPaid', { month: months[index] })
  );
}

function closesWhen(closingDate: string, today: string) {
  const days = dayDiff(today, closingDate);
  if (days < 0) return t('bill.closed');
  if (days === 0) return t('bill.closesToday');
  if (days === 1) return t('bill.closesTomorrow');
  return t('bill.closesIn', { days });
}

interface CardListItemProps {
  projection: CardProjection;
  today: string;
  viewMonth: string;
  /** Fatura aberta no painel (computador) ou na folha (celular). */
  selected: boolean;
  /** No computador, o botão diz se o cartão é o selecionado. */
  desktop: boolean;
  onSelect: () => void;
  /** "Paguei R$ X" da fatura vencida ou fechada, direto na lista (TELAS-10). */
  onPay: (entry: CardCycleBill) => void;
  onSaveClosingDay: (day: number) => void;
}

/** A fatura mais urgente a pagar: uma anterior fechada/vencida, senão a do ciclo, se fechada. */
export function urgentBill(projection: CardProjection): CardCycleBill | null {
  const { cycle, bill, status, earlier } = projection;
  const pending = earlier.find(
    (item) => item.status.state === 'closed' || item.status.state === 'late'
  );
  if (pending) return pending;
  return status.state === 'closed' || status.state === 'late' ? { cycle, bill, status } : null;
}

/**
 * Cartão na lista (TELAS-10): a face na cor do banco com a fatura mais urgente; tocar abre a
 * fatura ao lado (computador) ou numa folha (celular). Fatura vencida ou fechada mostra
 * "Paguei R$ X" logo abaixo, sem precisar abrir. Sem fechamento, a linha que pede o dia.
 */
export function CardListItem({
  projection,
  today,
  viewMonth,
  selected,
  desktop,
  onSelect,
  onPay,
  onSaveClosingDay,
}: CardListItemProps) {
  const { card, cycle, bill, status, earlier } = projection;
  const name = normalizeCardName(card.name);
  const headingId = `card-${card.id}`;
  const model = faceModel({ cycle, bill, status, earlier, today, viewMonth });
  const urgent = urgentBill(projection);
  const articleRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selected && !desktop) return;
    if (selected) articleRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected, desktop]);

  return (
    <article
      ref={articleRef}
      className={`ccard${selected ? ' is-selected' : ''}`}
      aria-labelledby={headingId}
      style={faceStyle(card.color, card.name)}
    >
      <div className={`cface${hasAccent(card.color, card.name) ? ' has-accent' : ''}`}>
        <CardFaceContent name={name} headingId={headingId} model={model} />
        <button
          type="button"
          className="cface-open"
          aria-label={t('list.open', { name })}
          aria-pressed={desktop ? selected : undefined}
          aria-haspopup={desktop ? undefined : 'dialog'}
          onClick={onSelect}
        />
      </div>
      {urgent ? (
        <div className="ccard-foot">
          <span className="cap num">
            {t('list.payHint', {
              month: formatMonthName((urgent.cycle.dueDate ?? urgent.cycle.end).slice(0, 7)),
            })}
          </span>
          <button
            type="button"
            className="btn btn-primary ccard-pay"
            aria-label={t('list.payLabel', {
              name,
              month: formatMonthName((urgent.cycle.dueDate ?? urgent.cycle.end).slice(0, 7)),
              amount: formatBRL(billShownValue(urgent.status)),
            })}
            onClick={() => onPay(urgent)}
          >
            {t('list.pay', { amount: formatBRL(billShownValue(urgent.status)) })}
          </button>
        </div>
      ) : null}
      {cycle.needsClosingDay ? (
        <ClosingDayPrompt cardName={name} onSave={onSaveClosingDay} />
      ) : null}
    </article>
  );
}

interface CardBillDetailProps {
  projection: CardProjection;
  /** Hoje de verdade: "fecha em N dias" e o progresso do ciclo contam a partir dele. */
  today: string;
  /** Mês visto: decide se o vencimento precisa dizer o mês. */
  viewMonth: string;
  deleteReason?: string;
  /** Marca ou desmarca a fatura de um ciclo (o mostrado ou um anterior). */
  onTogglePaid: (entry: CardCycleBill, paid: boolean) => void;
  onSetManual: (amount: number | null) => void;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * A fatura selecionada (TELAS-10): faturas anteriores ainda a pagar, o ciclo em linguagem
 * simples, fecha/vence, a ação principal com o mês, os lançamentos, o valor no banco e,
 * no rodapé, Editar e Excluir.
 */
export function CardBillDetail({
  projection,
  today,
  viewMonth,
  deleteReason,
  onTogglePaid,
  onSetManual,
  onEdit,
  onDelete,
}: CardBillDetailProps) {
  const { card, cycle, bill, status, earlier } = projection;
  const name = normalizeCardName(card.name);
  const [manualInput, setManualInput] = useState(
    formatMoneyInput(bill.manual, { hideNonPositive: true })
  );
  const cycleLength = dayDiff(cycle.start, cycle.end) + 1;
  const elapsed = Math.min(cycleLength, Math.max(0, dayDiff(cycle.start, today) + 1));
  const dueSameMonth = cycle.dueDate?.slice(0, 7) === viewMonth;
  const missing = bill.manual !== null ? bill.manual - bill.launched : 0;
  const headingId = `bill-${card.id}`;
  const model = faceModel({ cycle, bill, status, earlier, today, viewMonth });
  const labels = payLabels([...earlier.map((entry) => entry.cycle), cycle]);

  return (
    <div className="ccard ccard-detail">
      <p className="detail-kicker">
        {model.label} · <span className={`ccard-badge ${model.tone}`}>{model.status}</span>
      </p>
      <p className="amt num">{formatBRL(model.value)}</p>
      <div className="ccard-body">
        {earlier.map((entry) => (
          <EarlierBill
            key={entry.cycle.end}
            entry={entry}
            name={name}
            today={today}
            payLabel={labels[earlier.indexOf(entry)]}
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
              todoLabel={status.state === 'open' ? t('bill.markPaidEarly') : labels[earlier.length]}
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
    </div>
  );
}

/** Fatura de um ciclo anterior (fechada, vencida ou paga neste mês), com o "Marcar como paga". */
function EarlierBill({
  entry,
  name,
  today,
  payLabel,
  onTogglePaid,
}: {
  entry: CardCycleBill;
  name: string;
  today: string;
  payLabel: string;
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
        todoLabel={payLabel}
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
