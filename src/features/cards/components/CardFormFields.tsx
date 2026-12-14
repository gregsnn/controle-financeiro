import type { Dispatch, SetStateAction } from 'react';
import { detectBankColor } from '../../../shared/lib/bankColors';
import { applyMoneyMaskPreservingCaret } from '../../../shared/lib/format/moneyInput';
import type { CrudMode } from '../../../shared/ui/crud/useEntityCrud';
import type { CardFormState } from './cardForm';

interface CardFormFieldsProps {
  mode: CrudMode;
  form: CardFormState;
  setForm: Dispatch<SetStateAction<CardFormState>>;
}

function DayField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field card-bill-add-field">
      <span>{label}</span>
      <input
        className="card-bill-add-input"
        type="number"
        min="1"
        max="31"
        placeholder="Opcional"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
      />
    </label>
  );
}

/** Campos do cartão: no cadastro inclui a fatura do mês e a prévia da cor do banco. */
export function CardFormFields({ mode, form, setForm }: CardFormFieldsProps) {
  const isCreate = mode === 'create';
  const detectedColor = isCreate && form.name ? detectBankColor(form.name) : null;
  const set = (field: keyof CardFormState) => (value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  return (
    <div className="card-bill-add-form">
      <label className="field card-bill-add-field">
        <span>Nome do cartão</span>
        <input
          className="card-bill-add-input"
          type="text"
          placeholder="Ex.: Sicredi"
          value={form.name}
          onChange={(e) => set('name')(e.target.value)}
          autoComplete="off"
        />
      </label>
      {isCreate ? (
        <label className="field card-bill-add-field">
          <span>Fatura deste mês</span>
          <input
            className="card-bill-add-input"
            type="text"
            placeholder="0,00"
            value={form.bill}
            onChange={(e) => set('bill')(applyMoneyMaskPreservingCaret(e.target))}
            inputMode="decimal"
            autoComplete="off"
          />
        </label>
      ) : null}
      <DayField label="Dia de vencimento" value={form.dueDay} onChange={set('dueDay')} />
      <DayField label="Dia de fechamento" value={form.closingDay} onChange={set('closingDay')} />
      {isCreate ? (
        <p className="card-bill-add-hint">
          Fatura, vencimento e fechamento são opcionais. Você pode preencher depois.
        </p>
      ) : null}
      {detectedColor ? (
        <div className="color-detection-info">
          <p className="color-detection-label">
            Cor detectada automaticamente para <strong>{form.name}</strong>
          </p>
          <div
            className="color-preview"
            style={{
              background: `color-mix(in srgb, ${detectedColor} 18%, transparent)`,
              border: `2px solid ${detectedColor}`,
            }}
            title="Cor do cartão"
          />
        </div>
      ) : null}
    </div>
  );
}
