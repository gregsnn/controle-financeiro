import { formatBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import type { MonthOverride } from '../../../shared/domain/types';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import type { CrudEntity, FinanceStore, StoreState } from '../../../shared/state/financeStore';
import { selectViewMonthMargin } from '../../../shared/state/selectors';
import { parseCaptureInput } from '../engine/parser';
import { buildCapturePreview } from '../engine/previewBuilder';
import type { CaptureContext, CaptureDraft } from '../engine/types';
import { t } from '../i18n';
import {
  installmentInfo,
  savedText,
  withCleanDescription,
  withDefaultDate,
  withDefaultPayment,
} from './captureView';

const ENTITIES: CrudEntity[] = ['variableExpenses', 'fixedExpenses', 'installments', 'revenues'];

/** Margem, ids e ajustes do mês existentes antes de salvar: base do impacto e do Desfazer. */
export interface CaptureSnapshot {
  margin: MonthMargin;
  ids: Record<CrudEntity, Set<string>>;
  overrides: MonthOverride[];
}

/** Ajuste do mês que a captura criou ou mudou (fatura informada, fatura paga). */
export interface OverrideChange {
  identity: { type: MonthOverride['type']; itemId: string; monthKey: string };
  /** Como estava antes; `null` quando não existia. */
  before: MonthOverride | null;
}

export interface CreatedItem {
  entity: CrudEntity;
  id: string;
}

/** Frase → rascunho já com descrição limpa e data de hoje quando a frase não diz. */
export function deriveDraft(text: string, context: CaptureContext): CaptureDraft | null {
  if (!text.trim()) return null;
  return withDefaultPayment(
    withDefaultDate(withCleanDescription(parseCaptureInput(text, context).draft), context)
  );
}

export function takeSnapshot(state: StoreState): CaptureSnapshot {
  return {
    margin: selectViewMonthMargin(state),
    ids: Object.fromEntries(
      ENTITIES.map((entity) => [entity, new Set(state.data[entity].map((item) => item.id))])
    ) as CaptureSnapshot['ids'],
    overrides: state.data.monthOverrides,
  };
}

const overrideKey = (item: Pick<MonthOverride, 'type' | 'itemId' | 'monthKey'>) =>
  `${item.type}|${item.itemId}|${item.monthKey}`;
const sameOverride = (a: MonthOverride | undefined, b: MonthOverride | undefined) =>
  (a?.deletedAt ? undefined : a)?.amount === (b?.deletedAt ? undefined : b)?.amount &&
  Boolean(a && !a.deletedAt && a.paid) === Boolean(b && !b.deletedAt && b.paid) &&
  Boolean(a && !a.deletedAt) === Boolean(b && !b.deletedAt);

/** Ajustes do mês que mudaram desde o snapshot (o Desfazer da fatura os devolve). */
export function overridesChangedSince(
  state: StoreState,
  before: CaptureSnapshot
): OverrideChange[] {
  if (state.data.monthOverrides === before.overrides) return [];
  const previous = new Map(before.overrides.map((item) => [overrideKey(item), item]));
  return state.data.monthOverrides
    .filter((item) => !sameOverride(item, previous.get(overrideKey(item))))
    .map((item) => {
      const old = previous.get(overrideKey(item));
      return {
        identity: { type: item.type, itemId: item.itemId, monthKey: item.monthKey },
        before: old && !old.deletedAt ? old : null,
      };
    });
}

/** Itens criados desde o snapshot (o que o Desfazer descarta). */
export function createdSince(state: StoreState, before: CaptureSnapshot): CreatedItem[] {
  return ENTITIES.flatMap((entity) =>
    state.data[entity]
      .filter((item) => !before.ids[entity].has(item.id) && !item.deletedAt)
      .map((item) => ({ entity, id: item.id }))
  );
}

/** Nota do impacto quando o lançamento cai em outro mês (parcela futura, data adiante). */
export function impactNote(saved: CaptureDraft, context: CaptureContext): string | undefined {
  const monthKey = context.currentMonthKey;
  if (saved.intent === 'installment') {
    const parts = installmentInfo(saved, context);
    return parts.startMonth === monthKey
      ? t('impact.noteInstallment', {
          amount: formatBRL(parts.value),
          month: formatMonthName(monthKey),
        })
      : t('impact.noteLater', { month: formatMonthName(parts.startMonth) });
  }
  const date = saved.fields.date ? String(saved.fields.date) : '';
  if (saved.intent === 'variableExpense' && date && date.slice(0, 7) !== monthKey) {
    return t('impact.noteLater', { month: formatMonthName(date.slice(0, 7)) });
  }
  return undefined;
}

const TITLES = {
  fixedExpense: 'impact.titleFixed',
  installment: 'impact.titleInstallment',
  revenue: 'impact.titleRevenue',
  cardBill: 'impact.titleCardBill',
  markAsPaid: 'impact.titlePaid',
} as const;

export function impactTitle(saved: CaptureDraft): string {
  if (saved.intent === 'markAsPaid' && saved.fields.paymentTargetType === 'revenue') {
    return t('impact.titleReceived');
  }
  const key = TITLES[saved.intent as keyof typeof TITLES];
  return t(key ?? 'impact.title');
}

/** O que o sheet mostra depois de salvar: margem antes/depois e o que o Desfazer apaga. */
export interface ImpactState {
  before: MonthMargin;
  after: MonthMargin;
  saved: string;
  /** Título do impacto conforme o que foi salvo ("Receita salva", "Fatura salva"). */
  title: string;
  note?: string;
  created: CreatedItem[];
  overrides: OverrideChange[];
  text: string;
}

export function buildImpact(
  state: StoreState,
  saved: CaptureDraft,
  before: CaptureSnapshot,
  context: CaptureContext
): ImpactState {
  return {
    before: before.margin,
    after: selectViewMonthMargin(state),
    saved: savedText(saved, context, buildCapturePreview(saved).summary),
    title: impactTitle(saved),
    note: impactNote(saved, context),
    created: createdSince(state, before),
    overrides: overridesChangedSince(state, before),
    text: saved.rawText,
  };
}

/**
 * Antes de gravar, recalcula hoje no store. Se o dia virou com o sheet aberto, refaz o
 * rascunho com o contexto novo (senão "hoje" gravaria a data de ontem).
 */
export function freshDraft(
  store: FinanceStore,
  text: string,
  draft: CaptureDraft,
  context: CaptureContext
): { draft: CaptureDraft; context: CaptureContext } {
  const today = store.actions.refreshToday();
  if (today === context.today) return { draft, context };
  const next = { ...context, today, currentMonthKey: store.getState().viewMonth };
  return { draft: deriveDraft(text, next) ?? draft, context: next };
}
