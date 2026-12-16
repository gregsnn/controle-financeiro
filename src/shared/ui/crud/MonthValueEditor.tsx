import { useEffect, useId, useState, type FormEvent } from 'react';
import { formatBRL } from '../../lib/format/currency';
import {
  applyMoneyMaskPreservingCaret,
  formatMoneyInput,
  parseMoneyInput,
} from '../../lib/format/moneyInput';
import { moneyMessage } from './formValidation';
import { t } from './i18n';
import { ScopeField, type EditScope, type ScopeChoice, type ScopeLabels } from './ScopeField';

interface MonthValueEditorProps {
  /** Muda quando o item ou o mês mudam: o campo volta ao valor salvo. */
  itemKey: string;
  /** "Valor só em dezembro" / "Valor em dezembro". */
  label: string;
  /** Valor do mês agora (com o valor só deste mês, se houver). */
  value: number;
  /** Valor de sempre, para "voltar ao valor de sempre". */
  base: number;
  hasOverride: boolean;
  /** "Só em dezembro / De dezembro em diante", quando a mudança mexeria em outros meses. */
  scopeChoice: ScopeChoice | null;
  scopeLabels: ScopeLabels;
  tone?: 'receita';
  /** Grava o valor novo no escopo escolhido (sem pergunta: daqui em diante). */
  onSave: (amount: number, scope: EditScope) => void;
  onRestore: () => void;
}

/**
 * Valor do mês no detalhe de uma conta (USO-13 / DADOS-38): Enter salva e, quando o valor
 * muda, pergunta "Só em dezembro" ou "De dezembro em diante", como o formulário. O padrão é
 * "em diante", para um valor errado não continuar nos meses seguintes sem a pessoa ver.
 */
export function MonthValueEditor({
  itemKey,
  label,
  value,
  base,
  hasOverride,
  scopeChoice,
  scopeLabels,
  tone,
  onSave,
  onRestore,
}: MonthValueEditorProps) {
  const inputId = useId();
  const [text, setText] = useState(formatMoneyInput(value));
  const [scope, setScope] = useState<EditScope>('forward');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setText(formatMoneyInput(value));
    setScope('forward');
    setError(null);
  }, [itemKey, value]);

  const parsed = parseMoneyInput(text, { allowZero: false });
  const changed = parsed !== null && Math.abs(parsed - value) >= 0.005;
  const effectiveScope: EditScope = scopeChoice && scopeChoice.monthOnlyAllowed ? scope : 'forward';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problem = moneyMessage(text);
    if (problem) {
      setError(problem);
      return;
    }
    if (!changed || parsed === null) return;
    onSave(parsed, scopeChoice ? effectiveScope : 'forward');
  };

  return (
    <form className="month-value" onSubmit={submit} noValidate>
      <label className="field">
        <span>{label}</span>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          onChange={(event) => {
            setError(null);
            setText(applyMoneyMaskPreservingCaret(event.target));
          }}
        />
      </label>
      {error ? (
        <p className="form-error" id={`${inputId}-error`} role="alert">
          {error}
        </p>
      ) : null}
      {changed && scopeChoice ? (
        <ScopeField
          choice={scopeChoice}
          scope={effectiveScope}
          labels={scopeLabels}
          tone={tone}
          onChange={setScope}
        />
      ) : null}
      {changed ? (
        <button type="submit" className="btn btn-soft">
          {t('month.save')}
        </button>
      ) : null}
      {!changed && hasOverride ? (
        <button type="button" className="btn btn-text" onClick={onRestore}>
          {t('month.restore', { amount: formatBRL(base) })}
        </button>
      ) : null}
    </form>
  );
}
