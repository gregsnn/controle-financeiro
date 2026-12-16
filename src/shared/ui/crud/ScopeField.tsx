import { useId } from 'react';
import { nextRovingIndex } from '../roving';

/** A partir de quando vale a mudança de um compromisso que já existia antes do mês visto. */
export type EditScope = 'month' | 'forward';

/** Pergunta "só este mês / daqui em diante", quando a edição mexeria em meses passados. */
export interface ScopeChoice {
  month: string;
  /** "Só este mês" só vale quando muda apenas o valor. */
  monthOnlyAllowed: boolean;
}

export interface ScopeLabels {
  label: string;
  month: (month: string) => string;
  forward: (month: string) => string;
  monthHint: (month: string) => string;
  forwardHint: (month: string) => string;
  forwardOnlyHint: (month: string) => string;
}

/**
 * "Vale a partir de quando?" (DADOS-14): "Só em {mês}" ou "De {mês} em diante". Usado pelas
 * fixas e pelas receitas, para que editar nunca reescreva meses passados.
 */
export function ScopeField({
  choice,
  scope,
  labels,
  onChange,
  tone,
}: {
  choice: ScopeChoice;
  scope: EditScope;
  labels: ScopeLabels;
  onChange: (scope: EditScope) => void;
  tone?: 'receita';
}) {
  const labelId = useId();
  const effective = choice.monthOnlyAllowed ? scope : 'forward';
  const options: EditScope[] = ['month', 'forward'];
  return (
    <div className="field">
      <span id={labelId}>{labels.label}</span>
      <div
        className={tone ? `segmented ${tone}` : 'segmented'}
        role="radiogroup"
        aria-labelledby={labelId}
        onKeyDown={(event) => {
          if (!choice.monthOnlyAllowed) return;
          const next = nextRovingIndex(event.key, options.indexOf(effective), options.length);
          if (next === null) return;
          event.preventDefault();
          onChange(options[next]);
          // TELAS-28: o foco vai junto com a escolha (roving tabindex).
          event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
        }}
      >
        {options.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={effective === option}
            tabIndex={effective === option ? 0 : -1}
            disabled={option === 'month' && !choice.monthOnlyAllowed}
            onClick={() => onChange(option)}
          >
            {option === 'month' ? labels.month(choice.month) : labels.forward(choice.month)}
          </button>
        ))}
      </div>
      <p className="field-hint">
        {effective === 'month'
          ? labels.monthHint(choice.month)
          : choice.monthOnlyAllowed
            ? labels.forwardHint(choice.month)
            : labels.forwardOnlyHint(choice.month)}
      </p>
    </div>
  );
}
