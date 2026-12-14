import { Icon } from '../icons/Icon';

interface PaidStatusProps {
  paid: boolean;
  paidLabel: string;
  todoLabel: string;
  /** Nome acessível estável ("Marcar Aluguel como pago"); o estado vai em `aria-pressed`. */
  ariaLabel: string;
  onChange: (paid: boolean) => void;
}

/** "Pago" em verde com check, ou o botão "Marcar como pago" (substitui os toggles). */
export function PaidStatus({ paid, paidLabel, todoLabel, ariaLabel, onChange }: PaidStatusProps) {
  return (
    <button
      type="button"
      className={`status ${paid ? 'done' : 'todo'}`}
      aria-pressed={paid}
      aria-label={ariaLabel}
      onClick={() => onChange(!paid)}
    >
      {paid ? <Icon name="ok" /> : null}
      {paid ? paidLabel : todoLabel}
    </button>
  );
}
