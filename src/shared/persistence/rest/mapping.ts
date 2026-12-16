import type { ApiEntity, ApiEntityInput, ApiEntityName, ApiSettings } from '../../api/contract';
import type {
  Card,
  FixedExpense,
  Installment,
  MonthOverride,
  Revenue,
  Settings,
  Synced,
  VariableExpense,
} from '../../domain/types';
import { fromCents, toCents } from '../../lib/money';

/**
 * Conversão entre o formato do app (reais, campos opcionais) e o da API (centavos, `null`).
 * Campos são escolhidos um a um: nada extra vai para o servidor.
 */
const sync = (item: { updatedAt: string; deletedAt: string | null }) => ({
  updatedAt: item.updatedAt,
  deletedAt: item.deletedAt,
});
const opt = <T>(value: T | null | undefined): T | null => value ?? null;
/** Campo opcional do app: `null` da API vira ausência do campo. */
const some = <K extends string, V>(key: K, value: V | null) =>
  (value === null ? {} : { [key]: value }) as Partial<Record<K, V>>;

type Mapper<D extends { id: string }, K extends ApiEntityName> = {
  toApi(item: Synced<D>): ApiEntityInput<K>;
  fromApi(item: ApiEntity<K>): Synced<D>;
};

const cards: Mapper<Card, 'cards'> = {
  toApi: (item) => ({
    id: item.id,
    name: item.name,
    color: opt(item.color),
    dueDay: opt(item.dueDay),
    closingDay: opt(item.closingDay),
    createdOn: opt(item.createdOn),
    sortOrder: item.order ?? 0,
    deletedAt: item.deletedAt,
  }),
  fromApi: (item) => ({
    id: item.id,
    name: item.name,
    ...some('color', item.color),
    dueDay: item.dueDay,
    closingDay: item.closingDay,
    ...some('createdOn', item.createdOn),
    order: item.sortOrder,
    ...sync(item),
  }),
};

const fixedExpenses: Mapper<FixedExpense, 'fixedExpenses'> = {
  toApi: (item) => ({
    id: item.id,
    name: item.name,
    amountCents: toCents(item.amount),
    dueDay: opt(item.dueDay),
    category: item.category,
    paymentMethod: item.paymentMethod,
    cardId: opt(item.card),
    active: item.active,
    startMonth: item.startMonth,
    endMonth: opt(item.endMonth),
    notes: item.notes,
    recurring: opt(item.recurring),
    deletedAt: item.deletedAt,
  }),
  fromApi: (item) => ({
    id: item.id,
    name: item.name,
    amount: fromCents(item.amountCents),
    dueDay: item.dueDay,
    category: item.category,
    paymentMethod: item.paymentMethod,
    card: item.cardId,
    active: item.active,
    startMonth: item.startMonth,
    endMonth: item.endMonth,
    notes: item.notes,
    ...some('recurring', item.recurring),
    ...sync(item),
  }),
};

const variableExpenses: Mapper<VariableExpense, 'variableExpenses'> = {
  toApi: (item) => ({
    id: item.id,
    name: item.name,
    amountCents: toCents(item.amount),
    date: item.date,
    monthKey: item.monthKey,
    category: item.category,
    paymentMethod: item.paymentMethod,
    cardId: opt(item.card),
    paid: item.paid,
    notes: item.notes,
    deletedAt: item.deletedAt,
  }),
  fromApi: (item) => ({
    id: item.id,
    name: item.name,
    amount: fromCents(item.amountCents),
    date: item.date,
    monthKey: item.monthKey,
    category: item.category,
    paymentMethod: item.paymentMethod,
    card: item.cardId,
    paid: item.paid,
    notes: item.notes,
    ...sync(item),
  }),
};

const installments: Mapper<Installment, 'installments'> = {
  toApi: (item) => ({
    id: item.id,
    name: item.name,
    totalInstallments: item.totalInstallments,
    currentInstallment: item.currentInstallment,
    installmentValueCents: toCents(item.installmentValue),
    cardId: item.card,
    category: item.category,
    startMonth: item.startMonth,
    active: item.active,
    closedAt: opt(item.closedAt),
    deletedAt: item.deletedAt,
  }),
  fromApi: (item) => ({
    id: item.id,
    name: item.name,
    totalInstallments: item.totalInstallments,
    currentInstallment: item.currentInstallment,
    installmentValue: fromCents(item.installmentValueCents),
    card: item.cardId,
    category: item.category,
    startMonth: item.startMonth,
    active: item.active,
    closedAt: item.closedAt,
    ...sync(item),
  }),
};

const revenues: Mapper<Revenue, 'revenues'> = {
  toApi: (item) => ({
    id: item.id,
    name: item.name,
    baseAmountCents: toCents(item.baseAmount),
    active: item.active,
    startMonth: item.startMonth,
    paymentDay: opt(item.paymentDay),
    recurring: item.recurring ?? true,
    endMonth: opt(item.endMonth),
    notes: item.notes,
    deletedAt: item.deletedAt,
  }),
  fromApi: (item) => ({
    id: item.id,
    name: item.name,
    baseAmount: fromCents(item.baseAmountCents),
    active: item.active,
    startMonth: item.startMonth,
    paymentDay: item.paymentDay,
    recurring: item.recurring,
    endMonth: item.endMonth,
    notes: item.notes,
    ...sync(item),
  }),
};

const monthOverrides: Mapper<MonthOverride, 'monthOverrides'> = {
  toApi: (item) => ({
    id: item.id,
    type: item.type,
    itemId: item.itemId,
    monthKey: item.monthKey,
    amountCents: item.amount === undefined ? null : toCents(item.amount),
    name: opt(item.name),
    hidden: opt(item.hidden),
    paid: opt(item.paid),
    deletedAt: item.deletedAt,
  }),
  fromApi: (item) => ({
    id: item.id,
    type: item.type,
    itemId: item.itemId,
    monthKey: item.monthKey,
    ...some('name', item.name),
    ...some('hidden', item.hidden),
    ...some('paid', item.paid),
    ...some('amount', item.amountCents === null ? null : fromCents(item.amountCents)),
    ...sync(item),
  }),
};

export const MAPPERS = {
  cards,
  fixedExpenses,
  variableExpenses,
  installments,
  revenues,
  monthOverrides,
};

export const settingsToApi = (settings: Settings): ApiSettings => ({
  theme: settings.theme,
  lastBackupAt: settings.lastBackupAt ?? null,
});

export const settingsFromApi = (settings: ApiSettings): Settings => ({
  theme: settings.theme,
  ...(settings.lastBackupAt ? { lastBackupAt: settings.lastBackupAt } : {}),
});
