import { useId } from 'react';
import {
  applyMoneyMaskPreservingCaret,
  formatMoneyOnBlur,
  moneyProblem,
} from '../../lib/format/moneyInput';
import { FORM_MESSAGES } from '../crud/formValidation';

interface MoneyInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  /** Primeiro foco do diálogo (ex.: ao corrigir um gasto, USO-15). */
  autoFocusTarget?: boolean;
  /** Campo obrigatório (TELAS-29): `required` (o leitor de tela diz) e o * no rótulo. */
  required?: boolean;
}

/**
 * Campo de valor (DADOS-12): lê "7500", "7.500", "10,5" e "10.50" como o "Anotar gasto";
 * ao sair, mostra como entendeu ("7.500,00"). Sinal de menos e valores acima do limite
 * ficam visíveis com aviso, em vez de sumirem em silêncio.
 */
export function MoneyInput({
  label,
  value,
  onChange,
  placeholder = 'Ex.: 25,90',
  className = 'field',
  inputClassName,
  autoFocusTarget = false,
  required = false,
}: MoneyInputProps) {
  const hintId = useId();
  const problem = moneyProblem(value);
  const warning =
    problem === 'negative'
      ? FORM_MESSAGES.amountNegative
      : problem === 'tooLarge'
        ? FORM_MESSAGES.amountTooLarge
        : null;
  return (
    <div className="money-field">
      <label className={className}>
        <span>{label}</span>
        <input
          className={inputClassName}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          data-autofocus={autoFocusTarget ? '' : undefined}
          required={required || undefined}
          placeholder={placeholder}
          value={value}
          aria-invalid={warning ? true : undefined}
          aria-describedby={warning ? hintId : undefined}
          onChange={(event) => onChange(applyMoneyMaskPreservingCaret(event.target))}
          onBlur={() => {
            const formatted = formatMoneyOnBlur(value);
            if (formatted !== value) onChange(formatted);
          }}
        />
      </label>
      {warning ? (
        <small className="field-warn" id={hintId} role="alert">
          {warning}
        </small>
      ) : null}
    </div>
  );
}
