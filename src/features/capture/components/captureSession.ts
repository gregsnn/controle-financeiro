import { formatBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import type { CrudEntity, FinanceStore, StoreState } from '../../../shared/state/financeStore';
import { selectViewMonthMargin } from '../../../shared/state/selectors';
import { parseCaptureInput } from '../engine/parser';
import { buildCapturePreview } from '../engine/previewBuilder';
import type { CaptureContext, CaptureDraft } from '../engine/types';
import { t } from '../i18n';
import { installmentInfo, savedText, withCleanDescription, withDefaultDate } from './captureView';

const ENTITIES: CrudEntity[] = ['variableExpenses', 'fixedExpenses', 'installments', 'revenues'];

/** Margem e ids existentes antes de salvar: base do impacto e do Desfazer. */
export interface CaptureSnapshot {
  margin: MonthMargin;
  ids: Record<CrudEntity, Set<string>>;
}

export interface CreatedItem {
  entity: CrudEntity;
  id: string;
}

/** Frase → rascunho já com descrição limpa e data de hoje quando a frase não diz. */
export function deriveDraft(text: string, context: CaptureContext): CaptureDraft | null {
  if (!text.trim()) return null;
  return withDefaultDate(withCleanDescription(parseCaptureInput(text, context).draft), context);
}

export function takeSnapshot(state: StoreState): CaptureSnapshot {
  return {
    margin: selectViewMonthMargin(state),
    ids: Object.fromEntries(
      ENTITIES.map((entity) => [entity, new Set(state.data[entity].map((item) => item.id))])
    ) as CaptureSnapshot['ids'],
  };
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

/** O que o sheet mostra depois de salvar: margem antes/depois e o que o Desfazer apaga. */
export interface ImpactState {
  before: MonthMargin;
  after: MonthMargin;
  saved: string;
  note?: string;
  created: CreatedItem[];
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
    note: impactNote(saved, context),
    created: createdSince(state, before),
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
