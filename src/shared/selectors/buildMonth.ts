import { OVERRIDE_TYPES } from '../domain/constants';
import type {
  FixedExpense,
  Installment,
  MonthOverride,
  MonthView,
  MonthViewFixedExpense,
  MonthViewInstallment,
  MonthViewRevenue,
  MonthViewVariableExpense,
  Revenue,
  VariableExpense,
} from '../domain/types';
import { effectiveDay, monthDiff, toLocalDate } from '../lib/dates';
import { fromCents, toCents } from '../lib/money';
import { isMonthInRange, monthKey } from '../lib/utils';

interface OverrideWithHidden extends MonthOverride {
  hidden?: boolean;
}

function applyOverride<T extends object>(
  baseItem: T,
  override: OverrideWithHidden | undefined
): T & { overrideId?: string; hidden?: boolean } {
  if (!override) return baseItem;

  return {
    ...baseItem,
    ...('name' in override ? { name: override.name } : {}),
    ...('amount' in override ? { amount: override.amount } : {}),
    ...('hidden' in override ? { hidden: override.hidden } : {}),
    overrideId: override.id,
  };
}

type OverridesMap = Record<string, Map<string, MonthOverride>>;

function getOverridesMap(monthOverrides: MonthOverride[], monthKeyValue: string): OverridesMap {
  return monthOverrides.reduce((acc, override) => {
    if (override.monthKey !== monthKeyValue) return acc;
    const bucket = acc[override.type] || new Map();
    bucket.set(override.itemId, override);
    acc[override.type] = bucket;
    return acc;
  }, {} as OverridesMap);
}

function calculateCurrentInstallment(
  startMonth: string,
  currentInstallment: number,
  currentMonthKey: string
): number {
  return Math.max(1, (currentInstallment || 1) + monthDiff(startMonth, currentMonthKey));
}

export interface BuildMonthParams {
  fixedExpenses: FixedExpense[];
  variableExpenses?: VariableExpense[];
  installments: Installment[];
  revenues: Revenue[];
  monthOverrides: MonthOverride[];
  /** Mês usado quando `monthDate` não é informado. */
  currentDate?: Date;
  /** Hoje (`YYYY-MM-DD`) do store, para a receita já recebida por padrão. Sem ele, o relógio. */
  today?: string;
}

export function buildMonthView(state: BuildMonthParams, monthDate: Date | null = null): MonthView {
  const targetDate = monthDate || state.currentDate || new Date();
  const currentMonthKey = monthKey(targetDate);
  const overridesMap = getOverridesMap(state.monthOverrides, currentMonthKey);

  const monthRevenueAmounts: Record<string, number> = {};
  (state.monthOverrides || [])
    .filter(
      (override: MonthOverride) =>
        override.type === OVERRIDE_TYPES.REVENUE_AMOUNT && override.monthKey === currentMonthKey
    )
    .forEach((override: MonthOverride) => {
      if (override.amount !== undefined) {
        monthRevenueAmounts[override.itemId] = override.amount;
      }
    });

  const fixedExpenses: MonthViewFixedExpense[] = [];
  let despesasFixasTotal = 0;
  let despesasFixasPagasTotal = 0;
  const variableExpenses: MonthViewVariableExpense[] = [];
  let despesasVariaveisTotal = 0;
  let despesasVariaveisPagasTotal = 0;

  // Single pass: combine all filters into one loop
  for (const item of state.fixedExpenses) {
    // Check all conditions in one pass
    if (item.active === false) continue;
    if (item.recurring === false) {
      // Avulso: só no mês de início, e "Encerrar" (endMonth antes dele) o remove.
      if (item.startMonth !== currentMonthKey) continue;
      if (item.endMonth && currentMonthKey > item.endMonth) continue;
    } else if (!isMonthInRange(currentMonthKey, item.startMonth, item.endMonth)) {
      continue;
    }

    const overridden = applyOverride(
      item,
      overridesMap[OVERRIDE_TYPES.FIXED_EXPENSE]?.get(item.id) as OverrideWithHidden | undefined
    ) as MonthViewFixedExpense;
    const paid = overridesMap[OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT]?.get(item.id)?.paid === true;
    const finalItem: MonthViewFixedExpense = { ...overridden, paid };

    // Skip hidden items but still count total
    if (!(finalItem as MonthViewFixedExpense & { hidden?: boolean }).hidden) {
      fixedExpenses.push(finalItem);
      despesasFixasTotal += toCents(finalItem.amount);
      despesasFixasPagasTotal += finalItem.paid ? toCents(finalItem.amount) : 0;
    }
  }

  for (const item of state.variableExpenses || []) {
    if (item.monthKey !== currentMonthKey) continue;
    const finalItem: MonthViewVariableExpense = {
      ...item,
      amount: Number(item.amount || 0),
      paid: item.paid === true,
    };
    variableExpenses.push(finalItem);
    despesasVariaveisTotal += toCents(finalItem.amount);
    despesasVariaveisPagasTotal += finalItem.paid ? toCents(finalItem.amount) : 0;
  }

  const revenues: MonthViewRevenue[] = [];
  let receitasTotal = 0;
  const today = state.today ?? toLocalDate();
  const realMonthKey = today.slice(0, 7);
  const todayDay = Number(today.slice(8, 10));

  // Single pass: combine all filters into one loop
  for (const item of state.revenues) {
    // Check all conditions in one pass
    if (item.active === false) continue;
    if (item.recurring === false) {
      // Avulso: só no mês de início, e "Encerrar" (endMonth antes dele) o remove.
      if (item.startMonth !== currentMonthKey) continue;
      if (item.endMonth && currentMonthKey > item.endMonth) continue;
    } else if (!isMonthInRange(currentMonthKey, item.startMonth, item.endMonth)) {
      continue;
    }

    // Apply full revenue override (name/hidden/etc) if present, similar to fixed expenses
    const overridden = applyOverride(
      item,
      overridesMap[OVERRIDE_TYPES.REVENUE]?.get(item.id) as OverrideWithHidden | undefined
    );

    const revenueAmount = monthRevenueAmounts?.[item.id];
    // DADOS-32: no mês corrente a receita não vira "recebida" sozinha quando chega o dia;
    // fica "a confirmar" (`toConfirm`) até a pessoa marcar. Meses passados continuam
    // recebidos por padrão, como sempre foram (o histórico de quem já usa não muda).
    const paymentDay = effectiveDay(item.paymentDay || 1, currentMonthKey) ?? 1;
    const defaultReceived = currentMonthKey < realMonthKey;
    const paymentOverride = overridesMap[OVERRIDE_TYPES.REVENUE_PAYMENT]?.get(item.id);
    const received =
      paymentOverride && typeof paymentOverride.paid === 'boolean'
        ? paymentOverride.paid
        : defaultReceived;

    const final = {
      ...overridden,
      amount: revenueAmount !== undefined ? revenueAmount : item.baseAmount,
      received,
      toConfirm: !received && currentMonthKey === realMonthKey && paymentDay <= todayDay,
    } as MonthViewRevenue & { hidden?: boolean };

    // Skip hidden revenue items (but apply overrides to others)
    if (!final.hidden) {
      revenues.push(final);
      receitasTotal += toCents(final.amount);
    }
  }

  const installments: MonthViewInstallment[] = [];
  let installmentsTotal = 0;
  let installmentsPaidTotal = 0;

  // Single pass: combine all filters into one loop
  for (const item of state.installments) {
    // Check all conditions in one pass
    if (item.active === false) continue;
    if (!isMonthInRange(currentMonthKey, item.startMonth, item.closedAt)) continue;
    if (currentMonthKey < item.startMonth) continue;

    const calculatedInstallment = calculateCurrentInstallment(
      item.startMonth,
      item.currentInstallment || 1,
      currentMonthKey
    );
    const finalItem: MonthViewInstallment = {
      ...item,
      currentInstallment: calculatedInstallment,
      totalInstallments: Number(item.totalInstallments || 1),
      installmentValue: Number(item.installmentValue || 0),
      paid: overridesMap[OVERRIDE_TYPES.INSTALLMENT_PAYMENT]?.get(item.id)?.paid === true,
    };

    // Only add if current installment is still within range
    if (finalItem.currentInstallment <= finalItem.totalInstallments) {
      installments.push(finalItem);
      installmentsTotal += toCents(finalItem.installmentValue);
      installmentsPaidTotal += finalItem.paid ? toCents(finalItem.installmentValue) : 0;
    }
  }

  // totals computed during population loops above

  // Somas em centavos (sem erro de arredondamento), devolvidas em reais.
  const totals = {
    receitas: fromCents(receitasTotal),
    despesasFixas: fromCents(despesasFixasTotal),
    despesasVariaveis: fromCents(despesasVariaveisTotal),
    installments: fromCents(installmentsTotal),
    fixedExpensesPaid: fromCents(despesasFixasPagasTotal),
    variableExpensesPaid: fromCents(despesasVariaveisPagasTotal),
    installmentsPaid: fromCents(installmentsPaidTotal),
    despesasPaid: fromCents(
      despesasFixasPagasTotal + despesasVariaveisPagasTotal + installmentsPaidTotal
    ),
    despesas: fromCents(despesasFixasTotal + despesasVariaveisTotal + installmentsTotal),
    saldo: fromCents(
      receitasTotal - despesasFixasTotal - despesasVariaveisTotal - installmentsTotal
    ),
  };

  return {
    fixedExpenses,
    variableExpenses,
    revenues,
    installments,
    totals,
  };
}
