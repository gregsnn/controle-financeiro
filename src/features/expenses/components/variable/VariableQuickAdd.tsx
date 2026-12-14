import { useState, type FormEvent } from 'react';
import { applyMoneyMaskPreservingCaret } from '../../../../shared/lib/format/moneyInput';

interface VariableQuickAddProps {
  /** Devolve `true` quando o lançamento foi aceito (limpa os campos). */
  onSubmit: (name: string, amount: string) => Promise<boolean>;
}

/** Lançamento rápido: só descrição e valor; o resto vem das preferências. */
export function VariableQuickAdd({ onSubmit }: VariableQuickAddProps) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (await onSubmit(name, amount)) {
      setName('');
      setAmount('');
    }
  };

  return (
    <form
      className="variable-quick-add"
      aria-label="Adicionar despesa variável rápido"
      onSubmit={handleSubmit}
    >
      <input
        type="text"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Descrição rápida"
        aria-label="Descrição rápida"
        autoComplete="off"
      />
      <input
        type="text"
        value={amount}
        onChange={(event) => setAmount(applyMoneyMaskPreservingCaret(event.target))}
        placeholder="0,00"
        aria-label="Valor rápido"
        inputMode="numeric"
        autoComplete="off"
      />
      <button type="submit" disabled={!name.trim() || !amount.trim()}>
        Adicionar
      </button>
    </form>
  );
}
