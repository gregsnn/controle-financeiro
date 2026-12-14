import { Icon } from '../icons/Icon';

interface PaidStatusProps {
  paid: boolean;
  paidLabel: string;
  todoLabel: string;
  /** Item do botão ("Aluguel"): o nome acessível é "Marcar como pago: Aluguel" (WCAG 2.5.3). */
  name: string;
  onChange: (paid: boolean) => void;
}

/** "Pago" em verde com check, ou o botão "Marcar como pago" (substitui os toggles). */
export function PaidStatus({ paid, paidLabel, todoLabel, name, onChange }: PaidStatusProps) {
  return (
    <button
      type="button"
      className={`status ${paid ? 'done' : 'todo'}`}
      aria-label={`${paid ? paidLabel : todoLabel}: ${name}`}
      onClick={() => onChange(!paid)}
    >
      {paid ? <Icon name="ok" /> : null}
      {paid ? paidLabel : todoLabel}
    </button>
  );
}
