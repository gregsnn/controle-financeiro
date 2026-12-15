import { useMemo } from 'react';
import { formatMonthName, formatWeekdayDate } from '../../../shared/lib/format/intl';
import { dayReference, usesTodayReference } from '../../../shared/selectors/monthMargin';
import { useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCards,
  selectMonthView,
  selectToday,
  selectViewMonth,
  selectViewMonthBillGaps,
  selectViewMonthDailySpend,
  selectViewMonthMargin,
} from '../../../shared/state/selectors';
import { CategorySummary, categoryTotals } from '../../../shared/ui/category/CategorySummary';
import { useIsDesktop, useIsWide } from '../../../shared/ui/hooks/useMediaQuery';
import { t } from '../i18n';
import { AttentionList } from './AttentionList';
import { MonthMap } from './MonthMap';
import { OpenAccount } from './OpenAccount';
import { PaceHero } from './PaceHero';
import { StartGuide } from './StartGuide';
import { projectLeftover } from './projection';
import './TodayScreen.css';

interface TodayScreenProps {
  onAddRevenue: () => void;
  /** Abre Cartões; com `cardId`, já com a fatura daquele cartão aberta. */
  onOpenCards: (cardId?: string) => void;
  /** Abre Contas do mês; com `itemId`, já com aquele item selecionado. */
  onOpenCommitments: (itemId?: string) => void;
  /** Abre o "Anotar gasto" (para anotar os gastos de antes do app, DADOS-33). */
  onOpenCapture?: () => void;
  /** Roteiro do app vazio (USO-25): abre "Adicionar conta fixa" e "Adicionar cartão". */
  onAddFixed?: () => void;
  onAddCard?: () => void;
  /** Toque num dia do mapa do mês: abre o dia em Lançamentos (TELAS-30). */
  onOpenDay?: (date: string) => void;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Título da tela (TELAS-05 / USO-04): no mês corrente, o dia de hoje; em outro mês, o mês
 * visto, "fechado" ou "previsão". Visível no celular (curto) e no computador.
 */
function screenTitle(tense: 'past' | 'current' | 'future', monthKey: string, today: string) {
  if (tense !== 'current') {
    const month = `${capitalize(formatMonthName(monthKey))} de ${monthKey.slice(0, 4)}`;
    const text = t(tense === 'past' ? 'screen.titlePast' : 'screen.titleFuture', { month });
    return { long: text, short: text };
  }
  const long = t('screen.titleDate', {
    date: formatWeekdayDate(today).toLowerCase().replace('-feira', ''),
  });
  const weekday = formatWeekdayDate(today).slice(0, 3).toLowerCase();
  const short = t('screen.titleShort', {
    weekday,
    date: `${today.slice(8, 10)}/${today.slice(5, 7)}`,
  });
  return { long, short };
}

/** Quantas categorias aparecem em Hoje antes do "ver todas". */
const CATEGORY_LIMIT = 5;

/**
 * Hoje (TELAS-04): o herói ("pode gastar hoje") e, logo depois, "Precisa de atenção" (o que
 * pagar ou conferir, com a ação na linha). Depois o mapa do mês, a conta do mês e "Por
 * categoria" (TELAS-06). No celular, a mesma ordem, empilhada; no computador, duas colunas
 * (herói, mapa, categorias | atenção, conta).
 */
export function TodayScreen({
  onAddRevenue,
  onOpenCards,
  onOpenCommitments,
  onOpenCapture,
  onAddFixed,
  onAddCard,
  onOpenDay,
}: TodayScreenProps) {
  const margin = useFinanceSelector(selectViewMonthMargin);
  const monthKey = useFinanceSelector(selectViewMonth);
  const daily = useFinanceSelector(selectViewMonthDailySpend);
  const gaps = useFinanceSelector(selectViewMonthBillGaps);
  const today = useFinanceSelector(selectToday);
  const monthView = useFinanceSelector(selectMonthView);
  const cardCount = useFinanceSelector(selectCards).length;
  const isDesktop = useIsDesktop();
  const isWide = useIsWide();
  const showMap = margin.tense !== 'future' && margin.perDayPlan !== null;
  // Quanto sobra no fim do mês se continuar assim (só no mês corrente; DADOS-24).
  const projection = projectLeftover(margin, daily);
  const title = screenTitle(margin.tense, monthKey, today);
  // "Tudo do mês": contas fixas, parcelas e gastos, pela categoria de cada um.
  const categories = useMemo(
    () =>
      categoryTotals([
        ...monthView.fixedExpenses,
        ...monthView.installments.map((item) => ({
          category: item.category,
          amount: Number(item.installmentValue || 0),
        })),
        ...monthView.variableExpenses,
      ]),
    [monthView]
  );

  const hero = (
    <PaceHero
      key="hero"
      margin={margin}
      monthKey={monthKey}
      gaps={gaps}
      onAddRevenue={onAddRevenue}
      onOpenCommitments={() => onOpenCommitments()}
      onOpenCapture={onOpenCapture}
    />
  );
  const attention = (
    <AttentionList
      key="attention"
      onOpenCards={onOpenCards}
      onOpenCommitments={onOpenCommitments}
    />
  );
  const map =
    showMap && margin.perDayPlan !== null ? (
      <MonthMap
        key="map"
        daily={daily}
        plan={margin.perDayPlan}
        day={margin.d}
        todayRef={usesTodayReference(margin, margin.d) ? dayReference(margin, margin.d) : null}
        projection={projection}
        monthKey={monthKey}
        onOpenDay={onOpenDay}
      />
    ) : null;
  const guide = (
    <StartGuide
      key="guide"
      onAddRevenue={onAddRevenue}
      onAddFixed={onAddFixed}
      onAddCard={onAddCard}
      onOpenCapture={onOpenCapture}
    />
  );
  // USO-29: com o mês todo em zero, a conta do mês ("Contas fixas − R$ 0,00") e "Por
  // categoria" vazio não informam nada.
  const nothing =
    margin.R === 0 && margin.F === 0 && margin.P === 0 && margin.V === 0 && margin.G === 0;
  const account = nothing ? null : (
    <OpenAccount
      key="account"
      margin={margin}
      gaps={gaps}
      cardCount={cardCount}
      onOpenCards={() => onOpenCards()}
    />
  );
  const cats =
    categories.length === 0 ? null : (
      <CategorySummary
        key="cats"
        totals={categories}
        subtitle={t('categories.subtitle')}
        limit={CATEGORY_LIMIT}
      />
    );

  return (
    <div className="today">
      <h2 className="today-title">
        <span className="today-title-long">{title.long}</span>
        <span className="today-title-short" aria-hidden="true">
          {title.short}
        </span>
      </h2>
      {isWide ? (
        // TELAS-13: no ultrawide, três colunas (o mês | o que pede ação | as contas).
        <div className="today-cols is-wide">
          <div className="today-col">
            {hero}
            {guide}
            {map}
          </div>
          <div className="today-col">{attention}</div>
          <div className="today-col">
            {account}
            {cats}
          </div>
        </div>
      ) : isDesktop ? (
        <div className="today-cols">
          <div className="today-col">
            {hero}
            {guide}
            {map}
            {cats}
          </div>
          <div className="today-col">
            {attention}
            {account}
          </div>
        </div>
      ) : (
        <div className="today-col">
          {hero}
          {guide}
          {attention}
          {map}
          {account}
          {cats}
        </div>
      )}
    </div>
  );
}
