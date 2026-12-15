import { useState } from 'react';
import { useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectFixedExpenses,
  selectRevenues,
  selectStoredCards,
  selectVariableExpenses,
} from '../../../shared/state/selectors';
import { Icon } from '../../../shared/ui/icons/Icon';
import { t, type TodayMessageKey } from '../i18n';

/** Preferência leve (best-effort): a pessoa escondeu o roteiro. */
const HIDDEN_KEY = 'cf.startGuideHidden';
const readHidden = () => {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
};

interface StartGuideProps {
  onAddRevenue: () => void;
  onAddFixed?: () => void;
  onAddCard?: () => void;
  onOpenCapture?: () => void;
}

interface Step {
  key: string;
  title: TodayMessageKey;
  hint: TodayMessageKey;
  action: TodayMessageKey;
  done: boolean;
  onClick?: () => void;
}

/**
 * "Comece por aqui" (USO-25): o roteiro do app vazio. Quatro passos, cada um com o seu botão
 * e marcado quando feito; some quando os quatro estão feitos ou quando a pessoa esconde.
 */
export function StartGuide({
  onAddRevenue,
  onAddFixed,
  onAddCard,
  onOpenCapture,
}: StartGuideProps) {
  const revenues = useFinanceSelector(selectRevenues).length;
  const fixed = useFinanceSelector(selectFixedExpenses).length;
  const cards = useFinanceSelector(selectStoredCards).length;
  const expenses = useFinanceSelector(selectVariableExpenses).length;
  const [hidden, setHidden] = useState(readHidden);
  const steps: Step[] = [
    {
      key: 'revenue',
      title: 'start.revenue',
      hint: 'start.revenueHint',
      action: 'start.revenueAction',
      done: revenues > 0,
      onClick: onAddRevenue,
    },
    {
      key: 'fixed',
      title: 'start.fixed',
      hint: 'start.fixedHint',
      action: 'start.fixedAction',
      done: fixed > 0,
      onClick: onAddFixed,
    },
    {
      key: 'cards',
      title: 'start.cards',
      hint: 'start.cardsHint',
      action: 'start.cardsAction',
      done: cards > 0,
      onClick: onAddCard,
    },
    {
      key: 'expense',
      title: 'start.expense',
      hint: 'start.expenseHint',
      action: 'start.expenseAction',
      done: expenses > 0,
      onClick: onOpenCapture,
    },
  ];
  const doneCount = steps.filter((step) => step.done).length;
  if (hidden || doneCount === steps.length) return null;

  return (
    <section className="start-guide" aria-labelledby="start-guide-title">
      <div className="start-head">
        <h3 id="start-guide-title">{t('start.title')}</h3>
        <span className="start-count">
          {t('start.count', { done: doneCount, total: steps.length })}
        </span>
      </div>
      <p className="start-sub">{t('start.subtitle')}</p>
      <ol className="start-steps">
        {steps.map((step, index) => (
          <li key={step.key} className={step.done ? 'done' : undefined}>
            <span className="start-num" aria-hidden="true">
              {step.done ? <Icon name="ok" /> : index + 1}
            </span>
            <span className="start-text">
              <b>{t(step.title)}</b>
              <span>{step.done ? t('start.done') : t(step.hint)}</span>
            </span>
            {!step.done && step.onClick ? (
              <button type="button" className="btn btn-ghost start-btn" onClick={step.onClick}>
                {t(step.action)}
              </button>
            ) : null}
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="btn btn-text start-hide"
        onClick={() => {
          setHidden(true);
          try {
            window.localStorage.setItem(HIDDEN_KEY, '1');
          } catch {
            // Sem localStorage, o roteiro só volta ao recarregar.
          }
        }}
      >
        {t('start.hide')}
      </button>
    </section>
  );
}
