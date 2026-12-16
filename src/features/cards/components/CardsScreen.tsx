import { useEffect, useRef, useState } from 'react';
import type { CardBillItem } from '../../../shared/domain/types';
import {
  cycleBillMonth,
  projectCardBill,
  selectCardCycle,
  type CardCycleBill,
} from '../../../shared/selectors/cardCycle';
import {
  useFinanceActions,
  useFinanceSelector,
  useFinanceStore,
} from '../../../shared/state/hooks';
import { showToast } from '../../../shared/ui/Toast';
import {
  selectCardProjections,
  selectCards,
  selectFixedExpenses,
  selectInstallments,
  selectMonthOverrides,
  selectStoredCards,
  selectToday,
  selectVariableExpenses,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { EntityFormModal } from '../../../shared/ui/crud/EntityFormModal';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isOptionalDay,
  moneyMessage,
} from '../../../shared/ui/crud/formValidation';
import { useEntityCrud } from '../../../shared/ui/crud/useEntityCrud';
import { DetailPanel } from '../../../shared/ui/detail/DetailPanel';
import { useIsDesktop } from '../../../shared/ui/hooks/useMediaQuery';
import { AddButton, PageHead } from '../../../shared/ui/layout/PageHead';
import { ConfirmModal } from '../../../shared/ui/modals';
import { useCardDeleteReasons } from '../hooks/useCardDeleteReasons';
import { t } from '../i18n';
import { billLabel, faceModel } from '../../../shared/ui/cardFace/faceModel';
import { formatBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { CardBillDetail, CardListItem } from './CardBillCard';
import { CardFormFields } from './CardFormFields';
import {
  applyCardEdit,
  buildCardPayload,
  cardToForm,
  createCard,
  createCardId,
  emptyCardForm,
  type CardFormPayload,
  type CardFormState,
} from './cardForm';
import './CardsScreen.css';
import { sumMoney } from '../../../shared/lib/money';

const MODAL_LABELS = {
  create: { title: t('modal.createTitle'), submitLabel: t('modal.createSubmit') },
  edit: { title: t('modal.editTitle'), submitLabel: t('modal.editSubmit') },
};

interface PendingPayment {
  card: CardBillItem;
  entry: CardCycleBill;
}

/**
 * Cartões: a fatura de cada um no ciclo aberto, com fechamento e vencimento. `focusCardId`
 * abre já a fatura daquele cartão (clique em Hoje, TELAS-12).
 */
export function CardsScreen({
  focusCardId,
  newCardName,
  startCreate = false,
}: {
  focusCardId?: string;
  /** Abre o cadastro com este nome (cartão citado no Anotar e não cadastrado, DADOS-10). */
  newCardName?: string;
  /** Abre o cadastro vazio (roteiro "Comece por aqui" de Hoje, USO-25). */
  startCreate?: boolean;
}) {
  const cards = useFinanceSelector(selectCards);
  // Gravação parte dos cartões como estão salvos: a cor do banco derivada é só de exibição.
  const storedCards = useFinanceSelector(selectStoredCards);
  const projections = useFinanceSelector(selectCardProjections);
  const today = useFinanceSelector(selectToday);
  const monthKey = useFinanceSelector(selectViewMonth);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const installments = useFinanceSelector(selectInstallments);
  const variableExpenses = useFinanceSelector(selectVariableExpenses);
  const fixedExpenses = useFinanceSelector(selectFixedExpenses);
  const { setCardBills, restoreOverrides } = useFinanceActions();
  const store = useFinanceStore();
  const { setCardBillForMonth, setCardBillPaidForCycle } = useMonthOverridesActions();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmPay, setConfirmPay] = useState<PendingPayment | null>(null);
  const isDesktop = useIsDesktop();
  /**
   * Cartão aberto (TELAS-10/12): o que veio de Hoje; sem ele, no computador, o mais urgente.
   * `null`: fechado de propósito.
   */
  const [picked, setPicked] = useState<string | null | undefined>(focusCardId);
  const deleteReasons = useCardDeleteReasons({
    cardBills: cards,
    fixedExpenses,
    variableExpenses,
    installments,
    currentKey: today.slice(0, 7),
  });
  // O valor manual da fatura vive no mês do fechamento do ciclo que o cartão mostra.
  const billMonthOf = (card: CardBillItem) =>
    cycleBillMonth(selectCardCycle(card, monthKey, today));
  const billData = { fixedExpenses, variableExpenses, installments, monthOverrides };

  /**
   * Trocar o fechamento muda o ciclo mostrado e o mês em que a fatura informada vive:
   * o valor acompanha o ciclo, em vez de ficar preso no mês do fechamento antigo.
   */
  const saveCard = (previous: CardBillItem, next: CardBillItem) => {
    setCardBills(storedCards.map((card) => (card.id === previous.id ? next : card)));
    const from = billMonthOf(previous);
    const to = billMonthOf(next);
    if (from === to) return;
    const manual = projectCardBill(
      previous,
      selectCardCycle(previous, monthKey, today),
      billData
    ).manual;
    if (manual === null) return;
    setCardBillForMonth(previous.id, to, manual);
    setCardBillForMonth(previous.id, from, null);
  };

  const duplicateName = (name: string) => {
    const id = createCardId(name);
    return storedCards.some(
      (card) => card.id !== editingId && (card.id === id || createCardId(card.name ?? '') === id)
    );
  };

  const crud = useEntityCrud<CardBillItem, CardFormState, CardFormPayload>({
    actions: {
      add: (payload) => {
        const card = createCard(payload, today);
        setCardBills([...storedCards, card]);
        if (payload.initialBill !== null) {
          setCardBillForMonth(card.id, billMonthOf(card), payload.initialBill);
        }
      },
      update: (id, payload) => {
        const previous = storedCards.find((card) => card.id === id);
        if (previous) saveCard(previous, applyCardEdit(previous, payload));
      },
      remove: (id) => {
        const position = storedCards.findIndex((card) => card.id === id);
        const removed = storedCards[position];
        const overrides = store
          .getState()
          .data.monthOverrides.filter((item) => item.itemId === id && !item.deletedAt);
        setCardBills(storedCards.filter((card) => card.id !== id));
        if (removed) setCardBillForMonth(id, billMonthOf(removed), null);
        // DADOS-18: excluir cartão tem Desfazer (o cartão e a fatura informada voltam).
        return () => {
          if (!removed) return;
          const current = store.getState().data.cards;
          if (current.some((card) => card.id === id)) return;
          const next = [...current];
          next.splice(Math.min(position, next.length), 0, removed);
          setCardBills(next);
          restoreOverrides(overrides);
        };
      },
    },
    emptyForm: emptyCardForm,
    toForm: cardToForm,
    fromForm: buildCardPayload,
    validate: (form) =>
      firstPending([
        [hasText(form.name) && createCardId(form.name) !== '', FORM_MESSAGES.name],
        [!duplicateName(form.name), t('form.duplicate')],
        [isOptionalDay(form.dueDay), FORM_MESSAGES.day],
        [isOptionalDay(form.closingDay), FORM_MESSAGES.day],
        [!form.bill.trim() || moneyMessage(form.bill) === null, moneyMessage(form.bill) ?? ''],
      ]),
  });

  const openCreate = () => {
    setEditingId(null);
    crud.openCreate();
  };
  const openEdit = (card: CardBillItem) => {
    setEditingId(card.id);
    crud.openEdit(card);
  };
  // Vindo do Anotar ("mercado 230 nubank" sem o Nubank): o cadastro já abre com o nome.
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!newCardName || openedFor.current === newCardName) return;
    openedFor.current = newCardName;
    setEditingId(null);
    crud.openCreate();
    crud.setForm((form) => ({ ...form, name: newCardName }));
    // Só ao chegar com o nome; o formulário não reabre a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newCardName]);

  useEffect(() => {
    if (!startCreate || newCardName) return;
    setEditingId(null);
    crud.openCreate();
    // Só ao chegar pelo roteiro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startCreate]);

  const saveClosingDay = (cardId: string, closingDay: number) => {
    const previous = storedCards.find((card) => card.id === cardId);
    if (previous) saveCard(previous, { ...previous, closingDay });
  };

  /** Marca ou desmarca a fatura de um ciclo, com aviso e Desfazer. */
  const applyPayment = (card: CardBillItem, entry: CardCycleBill, paid: boolean) => {
    setCardBillPaidForCycle(card.id, entry.cycle, paid, paid ? entry.status.total : undefined);
    const label = billLabel(entry.cycle, entry.status);
    const name = normalizeCardName(card.name);
    showToast({
      text: paid
        ? t('pay.done', { label, name, amount: formatBRL(entry.status.total) })
        : t('pay.undone', { label, name }),
      action: {
        label: t('pay.undo'),
        onClick: () =>
          setCardBillPaidForCycle(
            card.id,
            entry.cycle,
            !paid,
            !paid ? (entry.status.paidAmount ?? entry.status.total) : undefined
          ),
      },
    });
  };
  /** DADOS-17: fatura ainda aberta só é marcada como paga depois de confirmar. */
  const togglePaid = (card: CardBillItem, entry: CardCycleBill, paid: boolean) => {
    if (paid && entry.status.state === 'open') setConfirmPay({ card, entry });
    else applyPayment(card, entry, paid);
  };

  // A mais urgente primeiro (vencida, depois a que vence antes); empate mantém a ordem do usuário.
  const ordered = projections
    .map((projection, index) => ({
      projection,
      index,
      model: faceModel({
        cycle: projection.cycle,
        bill: projection.bill,
        status: projection.status,
        earlier: projection.earlier,
        today,
        viewMonth: monthKey,
      }),
    }))
    .sort((a, b) => a.model.sortDate.localeCompare(b.model.sortDate) || a.index - b.index);
  const total = sumMoney(ordered.map((item) => item.model.toPay));
  const isCurrent = monthKey === today.slice(0, 7);
  const pay = confirmPay?.entry;

  const fallback = isDesktop ? (ordered[0]?.projection.card.id ?? null) : null;
  const exists = (id: string) => ordered.some(({ projection }) => projection.card.id === id);
  const selectedId =
    picked === undefined ? fallback : picked ? (exists(picked) ? picked : fallback) : null;
  const selected = ordered.find(({ projection }) => projection.card.id === selectedId)?.projection;
  const selectedName = selected ? normalizeCardName(selected.card.name) : '';

  return (
    <div className="cards-screen">
      <PageHead
        title={t('screen.title')}
        subtitle={
          ordered.length > 0
            ? t(isCurrent ? 'screen.subtitle' : 'screen.subtitleOther', {
                month: formatMonthName(monthKey),
                total: formatBRL(total),
                count: ordered.length,
              })
            : t('screen.subtitleEmpty')
        }
        action={<AddButton label={t('screen.add')} onClick={openCreate} />}
      />

      {projections.length === 0 ? (
        <div className="list cards-empty">
          <p className="empty">{t('screen.empty')}</p>
        </div>
      ) : (
        <div className={`cards-layout${isDesktop ? ' is-desktop' : ''}`}>
          <div className="cards-list" role="list" aria-label={t('list.label')}>
            {ordered.map(({ projection }) => (
              <div role="listitem" key={projection.card.id}>
                <CardListItem
                  projection={projection}
                  today={today}
                  viewMonth={monthKey}
                  desktop={isDesktop}
                  selected={projection.card.id === selectedId}
                  onSelect={() => setPicked(projection.card.id)}
                  onPay={(entry) => togglePaid(projection.card, entry, true)}
                  onSaveClosingDay={(day) => saveClosingDay(projection.card.id, day)}
                />
              </div>
            ))}
          </div>
          <div className="cards-side">
            <DetailPanel
              desktop={isDesktop}
              item={
                selected
                  ? { key: selected.card.id, title: t('detail.title', { name: selectedName }) }
                  : null
              }
              onClose={() => setPicked(null)}
              focusOnOpen={picked !== undefined}
              placeholder={<p className="detail-placeholder">{t('list.pick')}</p>}
            >
              {selected ? (
                <CardBillDetail
                  // Um ciclo novo remonta o detalhe: o campo do valor não carrega o de outro mês.
                  key={`${selected.card.id}-${cycleBillMonth(selected.cycle)}`}
                  projection={selected}
                  today={today}
                  viewMonth={monthKey}
                  deleteReason={deleteReasons[selected.card.id]}
                  onTogglePaid={(entry, paid) => togglePaid(selected.card, entry, paid)}
                  onSetManual={(amount) =>
                    setCardBillForMonth(selected.card.id, cycleBillMonth(selected.cycle), amount)
                  }
                  onEdit={() => openEdit(selected.card)}
                  onDelete={() => crud.openDelete(selected.card)}
                />
              ) : null}
            </DetailPanel>
          </div>
        </div>
      )}

      <EntityFormModal
        open={crud.isOpen}
        mode={crud.mode}
        labels={MODAL_LABELS}
        onClose={crud.closeModal}
        onSubmit={crud.submit}
        error={crud.error}
      >
        <CardFormFields mode={crud.mode} form={crud.form} setForm={crud.setForm} />
      </EntityFormModal>

      <ConfirmModal
        open={confirmPay !== null}
        title={t('pay.title', { name: normalizeCardName(confirmPay?.card.name ?? '') })}
        message={
          pay
            ? t('pay.message', {
                closes: pay.cycle.closingDate
                  ? t('pay.closesDay', { day: Number(pay.cycle.closingDate.slice(8, 10)) })
                  : t('pay.closesUnknown'),
                amount: formatBRL(pay.status.total),
              })
            : ''
        }
        confirmLabel={t('pay.confirm', { amount: formatBRL(pay?.status.total ?? 0) })}
        cancelLabel={t('pay.cancel')}
        onConfirm={() => {
          const target = confirmPay;
          setConfirmPay(null);
          if (target) applyPayment(target.card, target.entry, true);
        }}
        onCancel={() => setConfirmPay(null)}
      />

      <ConfirmModal
        open={crud.deleteTarget !== null}
        title={t('delete.title', { name: crud.deleteTarget?.name ?? '' })}
        message={t('delete.message', { name: crud.deleteTarget?.name ?? '' })}
        confirmLabel={t('delete.confirm')}
        cancelLabel={t('delete.cancel')}
        onConfirm={async () => {
          const name = crud.deleteTarget?.name ?? '';
          const undo = await crud.confirmDelete();
          if (undo) {
            showToast({
              text: t('delete.done', { name }),
              action: { label: t('delete.undo'), onClick: undo },
            });
          }
        }}
        onCancel={crud.cancelDelete}
      />
    </div>
  );
}
