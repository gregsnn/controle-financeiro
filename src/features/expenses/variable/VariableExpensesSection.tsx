import { Plus } from 'lucide-react';
import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type { CardBillItem, VariableExpense } from '../../../shared/domain/types';
import { useCardList } from '../../../shared/hooks/useCardList';
import { useI18n } from '../../../shared/lib/i18n';
import {
  applyMoneyMaskPreservingCaret,
  parseMoneyInput,
} from '../../../shared/lib/format/moneyInput';
import { toLocalDate, toMonthKey } from '../../../shared/lib/dates';
import { formatMoney } from '../../../shared/lib/utils';
import { CATEGORY_LABELS, categoryOptions, withCurrentOption } from '../../../shared/ui/constants';
import { Input } from '../../../shared/ui/inputs';
import { ConfirmModal, RuleModal } from '../../../shared/ui/modals';
import { RowActions } from '../../../shared/crud/RowActions';

type VariableExpensePayload = {
  name: string;
  amount: number;
  date: string;
  monthKey: string;
  category: string;
  paymentMethod: string;
  card: string | null;
  paid: boolean;
  notes: string;
};

type VariableExpenseFormState = {
  name: string;
  amount: string;
  date: string;
  category: string;
  paymentMethod: string;
  card: string;
  paid: string;
};

type VariableExpensePreferences = {
  category?: string;
  paymentMethod?: string;
  card?: string;
};

interface VariableExpensesSectionProps {
  items: VariableExpense[];
  currentMonthKey: string;
  cardList?: CardBillItem[];
  onAdd: (payload: VariableExpensePayload) => void | Promise<void>;
  onEdit: (id: string, payload: VariableExpensePayload) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
  onTogglePaid: (id: string, paid: boolean) => void | Promise<void>;
}

const VARIABLE_EXPENSE_PREFERENCES_KEY = 'ledger.variableExpensePreferences.v1';
const PAYMENT_METHODS = ['pix', 'debito', 'boleto', 'cartao'];

function defaultDateForMonth(monthKey: string) {
  if (monthKey === toMonthKey()) return toLocalDate();
  return `${monthKey}-01`;
}

function readVariableExpensePreferences(): VariableExpensePreferences {
  if (typeof window === 'undefined') return {};

  try {
    const raw = window.localStorage.getItem(VARIABLE_EXPENSE_PREFERENCES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as VariableExpensePreferences;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveVariableExpensePreferences(payload: VariableExpensePayload) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(
      VARIABLE_EXPENSE_PREFERENCES_KEY,
      JSON.stringify({
        category: payload.category,
        paymentMethod: payload.paymentMethod,
        card: payload.card || '',
      })
    );
  } catch {
    // Preference storage is best-effort; the expense itself must never fail because of it.
  }
}

function resolveDefaultCardId(cards: CardBillItem[], preferences: VariableExpensePreferences) {
  if (preferences.card && cards.some((card) => card.id === preferences.card)) {
    return preferences.card;
  }
  return cards[0]?.id || '';
}

function resolveDefaultPaymentMethod(
  defaultCardId: string,
  preferences: VariableExpensePreferences
) {
  if (
    preferences.paymentMethod &&
    PAYMENT_METHODS.includes(preferences.paymentMethod) &&
    (preferences.paymentMethod !== 'cartao' || defaultCardId)
  ) {
    return preferences.paymentMethod;
  }
  return defaultCardId ? 'cartao' : 'pix';
}

function emptyForm(
  monthKey: string,
  defaultCardId = '',
  preferences: VariableExpensePreferences = {}
): VariableExpenseFormState {
  const paymentMethod = resolveDefaultPaymentMethod(defaultCardId, preferences);
  return {
    name: '',
    amount: '',
    date: defaultDateForMonth(monthKey),
    category: preferences.category || 'outro',
    paymentMethod,
    card: defaultCardId,
    paid: paymentMethod === 'cartao' ? 'false' : 'true',
  };
}

function editForm(item: VariableExpense): VariableExpenseFormState {
  return {
    name: item.name || '',
    amount: Number(item.amount || 0)
      .toFixed(2)
      .replace('.', ','),
    date: item.date || `${item.monthKey}-01`,
    category: item.category || 'outro',
    paymentMethod: item.paymentMethod === 'cartao' ? 'cartao' : item.paymentMethod || 'pix',
    card: item.card || '',
    paid: item.paid ? 'true' : 'false',
  };
}

function buildPayload(
  form: VariableExpenseFormState,
  monthKey: string
): VariableExpensePayload | null {
  const amount = parseMoneyInput(form.amount, { allowZero: false });
  if (amount === null) return null;
  const date = form.date || defaultDateForMonth(monthKey);
  const paymentMethod = form.paymentMethod === 'cartao' ? 'cartao' : form.paymentMethod || 'pix';

  return {
    name: form.name.trim(),
    amount,
    date,
    monthKey: date.slice(0, 7) || monthKey,
    category: form.category || 'outro',
    paymentMethod,
    card: paymentMethod === 'cartao' ? form.card || null : null,
    paid: form.paid === 'true',
    notes: '',
  };
}

export function VariableExpensesSection({
  items,
  currentMonthKey,
  cardList,
  onAdd,
  onEdit,
  onDelete,
  onTogglePaid,
}: VariableExpensesSectionProps) {
  const { normalizeCardName } = useI18n();
  const cards = useCardList(cardList);
  const preferences = useMemo(() => readVariableExpensePreferences(), []);
  const defaultCardId = resolveDefaultCardId(cards, preferences);
  const [modal, setModal] = useState<{ mode: 'create' | 'edit'; itemId?: string } | null>(null);
  const [confirm, setConfirm] = useState<VariableExpense | null>(null);
  const [form, setForm] = useState<VariableExpenseFormState>(() =>
    emptyForm(currentMonthKey, defaultCardId, preferences)
  );
  const [quickName, setQuickName] = useState('');
  const [quickAmount, setQuickAmount] = useState('');

  const sortedItems = useMemo(
    () => [...items].sort((a, b) => String(b.date).localeCompare(String(a.date))),
    [items]
  );
  const total = sortedItems.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const cardLabelMap = useMemo(
    () =>
      cards.reduce(
        (acc, card) => {
          acc[card.id] = normalizeCardName(card.name);
          return acc;
        },
        {} as Record<string, string>
      ),
    [cards, normalizeCardName]
  );

  const openCreate = () => {
    setForm(emptyForm(currentMonthKey, defaultCardId, readVariableExpensePreferences()));
    setModal({ mode: 'create' });
  };

  const openEdit = (item: VariableExpense) => {
    setForm(editForm(item));
    setModal({ mode: 'edit', itemId: item.id });
  };

  const closeModal = () => setModal(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = buildPayload(form, currentMonthKey);
    if (!payload || !payload.name) return;
    if (modal?.mode === 'edit' && modal.itemId) {
      await onEdit(modal.itemId, payload);
    } else {
      await onAdd(payload);
    }
    saveVariableExpensePreferences(payload);
    closeModal();
  };

  const handleQuickSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const baseForm = emptyForm(currentMonthKey, defaultCardId, readVariableExpensePreferences());
    const payload = buildPayload(
      {
        ...baseForm,
        name: quickName,
        amount: quickAmount,
      },
      currentMonthKey
    );
    if (!payload || !payload.name) return;
    await onAdd(payload);
    saveVariableExpensePreferences(payload);
    setQuickName('');
    setQuickAmount('');
  };

  const paymentOptions = withCurrentOption(
    [
      { value: 'pix', label: 'Pix' },
      { value: 'debito', label: 'Débito' },
      { value: 'boleto', label: 'Boleto' },
      { value: 'cartao', label: 'Cartão' },
    ],
    form.paymentMethod
  );

  return (
    <>
      <section className="section expense-content-section variable-expenses-section">
        <div className="sec-header section-header--finflow">
          <div>
            <p className="sec-title">DESPESAS VARIÁVEIS</p>
            <p className="sec-description">
              {sortedItems.length} lançamento{sortedItems.length === 1 ? '' : 's'} -{' '}
              <span>{formatMoney(total)}</span>
            </p>
          </div>
          <div className="sec-actions">
            <button type="button" className="add-btn add-btn--primary" onClick={openCreate}>
              <Plus size={13} strokeWidth={2.4} aria-hidden />
              Nova despesa variável
            </button>
          </div>
        </div>

        <div className="card rule-table-card">
          <form
            className="variable-quick-add"
            aria-label="Adicionar despesa variável rápido"
            onSubmit={handleQuickSubmit}
          >
            <input
              type="text"
              value={quickName}
              onChange={(event) => setQuickName(event.target.value)}
              placeholder="Descrição rápida"
              aria-label="Descrição rápida"
              autoComplete="off"
            />
            <input
              type="text"
              value={quickAmount}
              onChange={(event) => setQuickAmount(applyMoneyMaskPreservingCaret(event.target))}
              placeholder="0,00"
              aria-label="Valor rápido"
              inputMode="numeric"
              autoComplete="off"
            />
            <button type="submit" disabled={!quickName.trim() || !quickAmount.trim()}>
              Adicionar
            </button>
          </form>
          {sortedItems.length ? (
            <table>
              <thead>
                <tr>
                  <th>Descrição</th>
                  <th>Categoria</th>
                  <th>Pagamento</th>
                  <th>Data</th>
                  <th>Valor</th>
                  <th>Status</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {sortedItems.map((item) => {
                  const paymentLabel =
                    item.paymentMethod === 'cartao'
                      ? cardLabelMap[item.card || ''] || 'Cartão'
                      : item.paymentMethod === 'pix'
                        ? 'Pix'
                        : item.paymentMethod === 'debito'
                          ? 'Débito'
                          : 'Boleto';

                  return (
                    <tr key={item.id}>
                      <td>
                        <span className="desktop-cell-value">{item.name}</span>
                        <div className="mobile-finance-item">
                          <div className="mobile-finance-main">
                            <div>
                              <strong>{item.name}</strong>
                              <span>
                                {item.date ? item.date.split('-').reverse().join('/') : 'Sem data'}{' '}
                                · {item.paid ? 'Pago' : 'Pendente'}
                              </span>
                            </div>
                            <p>{formatMoney(item.amount)}</p>
                          </div>
                          <details className="mobile-finance-details">
                            <summary>Detalhes</summary>
                            <dl>
                              <div>
                                <dt>Categoria</dt>
                                <dd>
                                  {CATEGORY_LABELS[item.category] || item.category.toUpperCase()}
                                </dd>
                              </div>
                              <div>
                                <dt>Pagamento</dt>
                                <dd>{paymentLabel}</dd>
                              </div>
                              <div>
                                <dt>Status</dt>
                                <dd>
                                  <label
                                    className={`table-status-toggle ${item.paid ? 'paid' : 'pending'}`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={item.paid}
                                      onChange={(event) =>
                                        onTogglePaid(item.id, event.target.checked)
                                      }
                                      aria-label={`Marcar ${item.name} como pago pelo card mobile`}
                                    />
                                    <span>{item.paid ? 'Pago' : 'Pendente'}</span>
                                  </label>
                                </dd>
                              </div>
                            </dl>
                            <RowActions
                              onEdit={() => openEdit(item)}
                              onDelete={() => setConfirm(item)}
                              ariaContext={`${item.name} pelo card mobile`}
                            />
                          </details>
                        </div>
                      </td>
                      <td>{CATEGORY_LABELS[item.category] || item.category.toUpperCase()}</td>
                      <td>{paymentLabel}</td>
                      <td>{item.date ? item.date.split('-').reverse().join('/') : '-'}</td>
                      <td className="variable-expense-value">{formatMoney(item.amount)}</td>
                      <td>
                        <label className={`table-status-toggle ${item.paid ? 'paid' : 'pending'}`}>
                          <input
                            type="checkbox"
                            checked={item.paid}
                            onChange={(event) => onTogglePaid(item.id, event.target.checked)}
                            aria-label={`Marcar ${item.name} como pago`}
                          />
                          <span>{item.paid ? 'Pago' : 'Pendente'}</span>
                        </label>
                      </td>
                      <td>
                        <RowActions
                          onEdit={() => openEdit(item)}
                          onDelete={() => setConfirm(item)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="rule-empty-state variable-expenses-empty">
              <p>Nenhuma despesa variável lançada ainda.</p>
              <span>Use descrição e valor para registrar um gasto pontual rapidamente.</span>
            </div>
          )}
        </div>
      </section>

      <ConfirmModal
        open={Boolean(confirm)}
        title="Confirmar exclusão"
        message={`Tem certeza que deseja apagar a despesa variável "${confirm?.name || ''}"?`}
        onConfirm={async () => {
          if (confirm) await onDelete(confirm.id);
          setConfirm(null);
        }}
        onCancel={() => setConfirm(null)}
      />

      <RuleModal
        open={Boolean(modal)}
        title={modal?.mode === 'edit' ? 'Editar despesa variável' : 'Nova despesa variável'}
        onClose={closeModal}
        onSubmit={handleSubmit}
        submitLabel={modal?.mode === 'edit' ? 'Salvar alterações' : 'Adicionar despesa'}
      >
        <div className="form-grid">
          <Input
            label="Descrição"
            value={form.name}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setForm((prev) => ({ ...prev, name: e.target.value }))
            }
            placeholder="Mercado, farmácia, restaurante..."
            autoFocus
          />
          <Input
            label="Valor"
            type="text"
            value={form.amount}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setForm((prev) => ({ ...prev, amount: applyMoneyMaskPreservingCaret(e.target) }))
            }
            inputMode="numeric"
            autoComplete="off"
            placeholder="0,00"
          />
        </div>
        <div className="form-grid tri">
          <Input
            label="Data"
            type="date"
            value={form.date}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setForm((prev) => ({ ...prev, date: e.target.value }))
            }
          />
          <label className="field">
            <span>Categoria</span>
            <select
              value={form.category}
              onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                setForm((prev) => ({ ...prev, category: e.target.value }))
              }
            >
              {categoryOptions(form.category).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Pagamento</span>
            <select
              value={form.paymentMethod}
              onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                setForm((prev) => ({
                  ...prev,
                  paymentMethod: e.target.value,
                  paid: e.target.value === 'cartao' ? 'false' : prev.paid,
                }))
              }
            >
              {paymentOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="form-grid">
          {form.paymentMethod === 'cartao' ? (
            <label className="field">
              <span>Cartão</span>
              <select
                value={form.card}
                onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                  setForm((prev) => ({ ...prev, card: e.target.value }))
                }
              >
                {cards.map((card) => (
                  <option key={card.id} value={card.id}>
                    {normalizeCardName(card.name)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="field">
            <span>Status</span>
            <select
              value={form.paid}
              onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                setForm((prev) => ({ ...prev, paid: e.target.value }))
              }
            >
              <option value="true">Pago</option>
              <option value="false">Pendente</option>
            </select>
          </label>
        </div>
      </RuleModal>
    </>
  );
}
