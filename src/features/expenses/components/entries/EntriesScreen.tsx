import { useEffect, useMemo, useRef, useState } from 'react';
import type { MonthViewInstallment, VariableExpense } from '../../../../shared/domain/types';
import { monthDiff, parseMonthKey, toLocalDate } from '../../../../shared/lib/dates';
import { formatBRL } from '../../../../shared/lib/format/currency';
import {
  formatMonthName,
  formatWeekdayShort,
  getDateFormat,
} from '../../../../shared/lib/format/intl';
import { normalizeCardName } from '../../../../shared/lib/i18n';
import {
  dayLevel,
  dayReference,
  usesTodayReference,
} from '../../../../shared/selectors/monthMargin';
import { getExpenseCard } from '../../../../shared/selectors/summarySelectors';
import { useFinanceActions, useFinanceSelector } from '../../../../shared/state/hooks';
import {
  selectCards,
  selectMonthInstallments,
  selectMonthVariableExpenses,
  selectToday,
  selectViewMonth,
  selectViewMonthMargin,
} from '../../../../shared/state/selectors';
import { EntityFormModal } from '../../../../shared/ui/crud/EntityFormModal';
import { DetailPanel } from '../../../../shared/ui/detail/DetailPanel';
import { AddButton, PageHead } from '../../../../shared/ui/layout/PageHead';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  moneyCheck,
} from '../../../../shared/ui/crud/formValidation';
import { useEntityCrud } from '../../../../shared/ui/crud/useEntityCrud';
import { CategoryTile, categoryKey } from '../../../../shared/ui/category/CategoryTile';
import { PayTag } from '../../../../shared/ui/category/Tags';
import { useIsDesktop } from '../../../../shared/ui/hooks/useMediaQuery';
import { ExpandableRow } from '../../../../shared/ui/list/ExpandableRow';
import { isAnyModalOpen } from '../../../../shared/ui/modals';
import { showToast } from '../../../../shared/ui/Toast';
import { t } from '../../i18n';
import { VariableExpenseForm } from '../variable/VariableExpenseForm';
import {
  buildVariableExpensePayload,
  emptyVariableExpenseForm,
  isDateInRange,
  saveVariableExpensePreferences,
  variableDateRange,
  variableExpenseToForm,
  type VariableExpenseFormState,
  type VariableExpensePayload,
} from '../variable/variableExpenseForm';
import { CategorySummary, categoryTotals } from '../../../../shared/ui/category/CategorySummary';
import { EntryDetail, ParcelDetail } from './EntryDetail';
import { keepFocusNear, rowById } from '../../../../shared/ui/focus';
import './EntriesScreen.css';

const MODAL_LABELS = {
  create: { title: t('entries.createTitle'), submitLabel: t('entries.createSubmit') },
  edit: { title: t('entries.editTitle'), submitLabel: t('entries.editSubmit') },
};

function dayTitle(date: string, today: string): string {
  const yesterday = toLocalDate(
    new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8)) - 1)
  );
  const weekday = formatWeekdayShort(date);
  const day = Number(date.slice(8, 10));
  if (date === today) return t('entries.today', { weekday, day });
  if (date === yesterday) return t('entries.yesterday', { weekday, day });
  return t('entries.dayTitle', {
    weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
    day,
  });
}

type Filter = 'tudo' | 'acima' | 'cartoes' | 'pix';
const FILTERS: Filter[] = ['tudo', 'acima', 'cartoes', 'pix'];
/** Texto sem acento e em minúsculas, para a busca achar "agua" em "Água". */
const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
/** Mesma régua do Mapa do mês (DADOS-21): dentro, quase no limite e acima. */
type DayLevel = 'ok' | 'near' | 'over' | 'none';

/**
 * Lançamentos: gastos do mês agrupados por dia (cabeçalho do dia numa linha, TELAS-22). Um
 * gasto abre o detalhe (TELAS-08): painel à direita no computador, folha de baixo no celular.
 * Registrar é sempre pelo Anotar gasto (TELAS-09).
 */
export interface EntriesScreenProps {
  onOpenCapture?: () => void;
  /** Abre um item em Contas do mês (a parcela do mês, DADOS-36). */
  onOpenCommitment?: (itemId: string) => void;
  /** Dia a mostrar ao abrir (`AAAA-MM-DD`, vindo do mapa do mês em Hoje, TELAS-30). */
  focusDate?: string;
}

export function EntriesScreen({ onOpenCapture, onOpenCommitment, focusDate }: EntriesScreenProps) {
  const items = useFinanceSelector(selectMonthVariableExpenses);
  const monthParcels = useFinanceSelector(selectMonthInstallments);
  const cards = useFinanceSelector(selectCards);
  const monthKey = useFinanceSelector(selectViewMonth);
  const today = useFinanceSelector(selectToday);
  const margin = useFinanceSelector(selectViewMonthMargin);
  const { add, update, remove, restore, changeMonth } = useFinanceActions();
  const isDesktop = useIsDesktop();
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('tudo');
  // USO-11: busca pelo nome e filtros por cartão e por categoria, somados ao filtro acima.
  const [query, setQuery] = useState('');
  const [cardFilter, setCardFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!isDesktop) return undefined;
    // No computador, "/" leva à busca (fora de campos de texto e de diálogos).
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target) || isAnyModalOpen()) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDesktop]);

  const cardNames = useMemo(
    () => Object.fromEntries(cards.map((card) => [card.id, normalizeCardName(card.name)])),
    [cards]
  );
  const range = variableDateRange(today);
  const dateRangeMessage = t('entries.dateRange', {
    from: range.min.split('-').reverse().join('/'),
    to: range.max.split('-').reverse().join('/'),
  });
  const crud = useEntityCrud<VariableExpense, VariableExpenseFormState, VariableExpensePayload>({
    actions: {
      add: (payload) => add('variableExpenses', payload),
      update: (id, payload) => update('variableExpenses', id, payload),
      remove: (id) => remove('variableExpenses', id),
    },
    emptyForm: () => emptyVariableExpenseForm(monthKey),
    toForm: variableExpenseToForm,
    fromForm: (form) => buildVariableExpensePayload(form, monthKey),
    validate: (form) =>
      firstPending([
        [hasText(form.name), FORM_MESSAGES.description],
        moneyCheck(form.amount),
        [form.date === '' || /^\d{4}-\d{2}-\d{2}$/.test(form.date), FORM_MESSAGES.date],
        [isDateInRange(form.date, today), dateRangeMessage],
      ]),
    onSaved: (payload) => {
      saveVariableExpensePreferences(payload);
      // DADOS-40: gasto salvo em outro mês sumia da lista sem aviso.
      if (payload.monthKey !== monthKey) {
        const target = payload.monthKey;
        showToast({
          text: t('entries.savedElsewhere', {
            month: getDateFormat({ month: 'long', year: 'numeric' }).format(parseMonthKey(target)),
          }),
          action: {
            label: t('entries.goToMonth'),
            onClick: () => changeMonth(monthDiff(monthKey, target)),
          },
        });
      }
    },
  });

  const sorted = useMemo(
    () =>
      [...items].sort(
        (a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))
      ),
    [items]
  );
  const isToday = (date: string) =>
    date === today && usesTodayReference(margin, Number(date.slice(8, 10)));
  const days = useMemo(() => {
    const byDay = new Map<string, VariableExpense[]>();
    sorted.forEach((item) => byDay.set(item.date, [...(byDay.get(item.date) ?? []), item]));
    return [...byDay.entries()].map(([date, dayItems]) => {
      const dayTotal = dayItems.reduce((sum, item) => sum + Number(item.amount || 0), 0);
      // A mesma régua do Mapa do mês (DADOS-21): hoje, o que dava para gastar hoje; nos
      // outros dias, o plano do dia.
      const plan =
        date === today ? dayReference(margin, Number(date.slice(8, 10))) : margin.perDayPlan;
      const level: DayLevel = plan === null ? 'none' : dayLevel(dayTotal, plan);
      return { date, dayItems, dayTotal, plan, level };
    });
  }, [sorted, today, margin]);
  const needle = plain(query);
  const matches = (item: { name: string; notes?: string; category: string }, card: string) =>
    (!needle || plain(`${item.name} ${item.notes ?? ''}`).includes(needle)) &&
    (!cardFilter || card === cardFilter) &&
    (!categoryFilter || categoryKey(item.category) === categoryFilter);
  const filtering = filter !== 'tudo' || Boolean(needle || cardFilter || categoryFilter);
  const groups = days
    .filter((day) => filter !== 'acima' || day.level === 'over')
    .map((day) => ({
      ...day,
      shown: day.dayItems.filter(
        (item) =>
          matches(item, getExpenseCard(item) ?? '') &&
          (filter === 'cartoes'
            ? Boolean(getExpenseCard(item))
            : filter === 'pix'
              ? item.paymentMethod === 'pix'
              : true)
      ),
    }))
    .filter((day) => day.shown.length > 0);
  // DADOS-36: a parcela do mês aparece com o selo "1/3", no valor da parcela (é só ela que
  // pesa no mês). Ela já entra nas contas do mês (P), então fica fora do total dos dias e da
  // régua do dia, para não contar duas vezes.
  const parcels = monthParcels.filter(
    (item) =>
      (filter === 'tudo' || filter === 'cartoes') &&
      matches({ ...item, notes: '' }, item.card ?? '')
  );
  const parcelsTotal = parcels.reduce((sum, item) => sum + Number(item.installmentValue || 0), 0);
  const shownTotal =
    groups.reduce(
      (sum, day) => sum + day.shown.reduce((acc, item) => acc + Number(item.amount || 0), 0),
      0
    ) + parcelsTotal;
  const cardOptions = cards.filter(
    (card) =>
      items.some((item) => getExpenseCard(item) === card.id) ||
      monthParcels.some((item) => item.card === card.id)
  );
  const clearFilters = () => {
    setFilter('tudo');
    setQuery('');
    setCardFilter('');
    setCategoryFilter(null);
  };
  const categories = useMemo(() => categoryTotals(sorted), [sorted]);
  const total = sorted.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const biggestId = sorted.reduce<VariableExpense | null>(
    (best, item) => (!best || item.amount > best.amount ? item : best),
    null
  )?.id;
  const selected = sorted.find((item) => item.id === openId) ?? null;
  const selectedParcel: MonthViewInstallment | null =
    monthParcels.find((item) => `parcela:${item.id}` === openId) ?? null;
  // USO-15: no computador, "E" abre Editar do gasto aberto (fora de campos e diálogos).
  const openEdit = crud.openEdit;
  useEffect(() => {
    if (!isDesktop || !selected) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'e' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target) || isAnyModalOpen()) return;
      event.preventDefault();
      openEdit(selected);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDesktop, selected, openEdit]);

  // TELAS-30: vindo do mapa do mês, rola até o dia e leva o foco ao primeiro gasto dele.
  useEffect(() => {
    if (!focusDate) return;
    const section = document.querySelector<HTMLElement>(`[data-day="${CSS.escape(focusDate)}"]`);
    section?.scrollIntoView?.({ block: 'start' });
    section?.querySelector<HTMLElement>('.row-main')?.focus({ preventScroll: true });
  }, [focusDate]);

  const deleteItem = (item: VariableExpense) => {
    // TELAS-17: depois de excluir, o foco vai para a linha seguinte (ou a anterior).
    keepFocusNear(rowById(item.id));
    remove('variableExpenses', item.id);
    setConfirmId(null);
    setOpenId(null);
    showToast({
      text: t('entries.deleted'),
      action: { label: t('entries.undo'), onClick: () => restore('variableExpenses', item) },
    });
  };

  const actionsFor = (item: VariableExpense) =>
    confirmId === item.id ? (
      <>
        <p role="alert">
          {t('entries.confirmDelete', { name: item.name, amount: formatBRL(item.amount) })}
        </p>
        <button type="button" className="btn btn-danger" onClick={() => deleteItem(item)}>
          {t('entries.delete')}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setConfirmId(null)}>
          {t('entries.keep')}
        </button>
      </>
    ) : (
      <>
        <button type="button" className="btn btn-ghost" onClick={() => crud.openEdit(item)}>
          {t('entries.edit')}
        </button>
        <button type="button" className="btn btn-danger" onClick={() => setConfirmId(item.id)}>
          {t('entries.delete')}
        </button>
      </>
    );

  const month = formatMonthName(monthKey);
  const filters = (
    <div className="entry-tools">
      <input
        ref={searchRef}
        type="search"
        className="entry-search"
        aria-label={t('entries.searchLabel')}
        placeholder={t(isDesktop ? 'entries.searchPlaceholderKey' : 'entries.searchPlaceholder')}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && query) {
            event.stopPropagation();
            setQuery('');
          }
        }}
      />
      <div className="pills entry-filters" role="group" aria-label={t('entries.filterLabel')}>
        {FILTERS.map((id) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {t(`entries.filter.${id}`)}
          </button>
        ))}
      </div>
      <div className="entry-selects">
        {cardOptions.length > 0 ? (
          <label>
            <span className="sr-only">{t('entries.cardFilter')}</span>
            <select value={cardFilter} onChange={(event) => setCardFilter(event.target.value)}>
              <option value="">{t('entries.cardAll')}</option>
              {cardOptions.map((card) => (
                <option key={card.id} value={card.id}>
                  {cardNames[card.id]}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label>
          <span className="sr-only">{t('entries.categoryFilter')}</span>
          <select
            value={categoryFilter ?? ''}
            onChange={(event) => setCategoryFilter(event.target.value || null)}
          >
            <option value="">{t('entries.categoryAll')}</option>
            {categoryTotals([
              ...items,
              ...monthParcels.map((item) => ({ ...item, amount: item.installmentValue })),
            ]).map((entry) => (
              <option key={entry.key} value={entry.key}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>
        {filtering ? (
          <>
            <span className="entry-filtered num" role="status">
              {t('entries.filteredTotal', { amount: formatBRL(shownTotal) })}
            </span>
            <button type="button" className="btn btn-ghost entry-clear" onClick={clearFilters}>
              {t('entries.clearFilters')}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
  const parcelSection =
    parcels.length > 0 ? (
      <section aria-label={t('entries.parcels', { month })} className="list day-card parcels">
        <div className="day-head">
          <h3>{t('entries.parcels', { month })}</h3>
          <span className="tot num">
            <b>{formatBRL(parcelsTotal)}</b>
          </span>
          <span className="parcel-note">{t('entries.parcelsNote')}</span>
        </div>
        {parcels.map((item) => (
          <ExpandableRow
            key={item.id}
            tile={<CategoryTile category={item.category} />}
            title={item.name}
            subtitle={
              <span className="tags">
                <span
                  className="tag parcel"
                  aria-label={t('entries.parcelTagLabel', {
                    current: item.currentInstallment,
                    total: item.totalInstallments,
                  })}
                >
                  {t('entries.parcelTag', {
                    current: item.currentInstallment,
                    total: item.totalInstallments,
                  })}
                </span>
                <PayTag item={{ paymentMethod: 'cartao', card: item.card }} cards={cards} />
              </span>
            }
            value={formatBRL(item.installmentValue)}
            expanded={false}
            selected={selectedParcel?.id === item.id}
            showMore={false}
            onToggle={() => {
              setConfirmId(null);
              const key = `parcela:${item.id}`;
              setOpenId((current) => (current === key ? null : key));
            }}
          />
        ))}
      </section>
    ) : null;
  const list = (
    <div className="entries-list">
      <PageHead
        className="entries-head"
        title={t('entries.title')}
        subtitle={
          // USO-29: sem gasto, o resumo "0 gastos: R$ 0,00" não informa nada.
          sorted.length === 0
            ? undefined
            : sorted.length === 1
              ? t('entries.summaryOne', { amount: formatBRL(total), month })
              : t('entries.summary', { count: sorted.length, amount: formatBRL(total), month })
        }
        action={
          // TELAS-09 / TELAS-21: o botão de criar desta tela é o próprio Anotar gasto. No
          // celular ele já está na barra de baixo.
          isDesktop && onOpenCapture ? (
            <AddButton label={t('entries.add')} onClick={onOpenCapture} />
          ) : null
        }
      />
      {sorted.length > 0 || monthParcels.length > 0 ? filters : null}
      {sorted.length === 0 && monthParcels.length === 0 ? (
        <div className="list entries-empty">
          <p className="empty">
            {t(isDesktop ? 'entries.emptyDesktop' : 'entries.empty', { month })}
          </p>
        </div>
      ) : groups.length === 0 && parcels.length === 0 && filtering ? (
        <div className="list entries-empty">
          <p className="empty">{t('entries.filterEmpty', { month })}</p>
        </div>
      ) : null}
      {parcelSection}
      {groups.map(({ date, shown, dayTotal, plan, level }) => {
        const title = dayTitle(date, today);
        const todayRow = isToday(date);
        const noRoom = todayRow && plan === 0;
        const ratio = plan ? Math.min(100, (dayTotal / plan) * 100) : 100;
        const warn = noRoom
          ? t('entries.noRoomToday')
          : level === 'ok'
            ? t(todayRow ? 'entries.onToday' : 'entries.onPlan')
            : level === 'near'
              ? t('entries.nearPlan')
              : t(todayRow ? 'entries.aboveToday' : 'entries.abovePlan', {
                  amount: formatBRL(dayTotal - (plan ?? 0)),
                });
        return (
          <section
            key={date}
            aria-label={title}
            className={`list day-card ${level}`}
            data-day={date}
          >
            {/* TELAS-22: o dia numa linha (ponto colorido, nome, total de quanto podia); a
                barra só aparece nos dias que passaram. */}
            <div className="day-head">
              <span className="day-dot" aria-hidden="true" />
              <h3>{title}</h3>
              {plan !== null ? (
                <span className={`day-warn${level === 'ok' && !noRoom ? ' sr-only' : ''}`}>
                  {warn}
                </span>
              ) : null}
              <span className="tot num">
                <b>{formatBRL(dayTotal)}</b>
                {plan ? (
                  <span className="of">
                    {t('entries.of', { plan: formatBRL(plan) })}
                    <span className="of-label">
                      {t(todayRow ? 'entries.ofTodayLabel' : 'entries.ofPlanLabel')}
                    </span>
                  </span>
                ) : null}
              </span>
            </div>
            {plan !== null && (level === 'over' || noRoom) ? (
              <span className="day-bar" aria-hidden="true">
                <span style={{ width: `${noRoom ? 100 : ratio}%` }} />
              </span>
            ) : null}
            {shown.map((item) => (
              <ExpandableRow
                key={item.id}
                rowId={item.id}
                tile={<CategoryTile category={item.category} />}
                title={item.name}
                subtitle={
                  <span className="tags">
                    <PayTag item={item} cards={cards} />
                  </span>
                }
                value={formatBRL(item.amount)}
                expanded={false}
                selected={selected?.id === item.id}
                showMore={false}
                onToggle={() => {
                  setConfirmId(null);
                  setOpenId((current) => (current === item.id ? null : item.id));
                }}
              />
            ))}
          </section>
        );
      })}
    </div>
  );

  const categoryBlock =
    categories.length > 0 ? (
      <CategorySummary
        totals={categories}
        subtitle={t('categories.subtitle')}
        selected={categoryFilter}
        onSelect={(key) => {
          setCategoryFilter(key);
          // No celular, as categorias ficam no fim: volta ao topo para ver a lista filtrada.
          if (!isDesktop && key) window.scrollTo?.({ top: 0 });
        }}
      />
    ) : null;
  const detail = (
    <DetailPanel
      desktop={isDesktop}
      item={
        selected
          ? { key: selected.id, title: selected.name }
          : selectedParcel
            ? { key: `parcela:${selectedParcel.id}`, title: selectedParcel.name }
            : null
      }
      onClose={() => {
        setConfirmId(null);
        setOpenId(null);
      }}
      placeholder={categoryBlock}
    >
      {selected ? (
        <EntryDetail
          item={selected}
          cards={cards}
          cardNames={cardNames}
          free={margin.L}
          isBiggest={selected.id === biggestId && sorted.length > 1}
          actions={actionsFor(selected)}
        />
      ) : selectedParcel ? (
        <ParcelDetail
          item={selectedParcel}
          monthKey={monthKey}
          cardNames={cardNames}
          onOpen={
            onOpenCommitment
              ? () => {
                  setOpenId(null);
                  onOpenCommitment(selectedParcel.id);
                }
              : undefined
          }
        />
      ) : null}
    </DetailPanel>
  );

  return (
    <div className={isDesktop ? 'split' : undefined}>
      {list}
      {isDesktop ? (
        <div className="entries-side">{detail}</div>
      ) : (
        <>
          {/* No celular, os gastos vêm primeiro; as categorias ficam no fim da lista. */}
          <div className="entries-cats">{categoryBlock}</div>
          {detail}
        </>
      )}

      <EntityFormModal
        open={crud.isOpen}
        mode={crud.mode}
        labels={MODAL_LABELS}
        onClose={crud.closeModal}
        onSubmit={crud.submit}
        error={crud.error}
      >
        <VariableExpenseForm
          form={crud.form}
          setForm={crud.setForm}
          cards={cards}
          editing={crud.mode === 'edit'}
        />
      </EntityFormModal>
    </div>
  );
}
