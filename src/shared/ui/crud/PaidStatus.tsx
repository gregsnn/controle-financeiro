import { Icon } from '../icons/Icon';

interface PaidStatusProps {
  paid: boolean;
  paidLabel: string;
  todoLabel: string;
  /** Item do botão ("Aluguel"): o nome acessível é "Marcar como pago: Aluguel" (WCAG 2.5.3). */
  name: string;
  onChange: (paid: boolean) => void;
  /** `circle`: círculo de 44 px com o check (listas de compromissos). */
  variant?: 'text' | 'circle';
  /** Vencido e não pago: o círculo fica vermelho. */
  late?: boolean;
}

/** "Pago" em verde com check, ou o botão "Marcar como pago" (substitui os toggles). */
export function PaidStatus({
  paid,
  paidLabel,
  todoLabel,
  name,
  onChange,
  variant = 'text',
  late = false,
}: PaidStatusProps) {
  if (variant === 'circle') {
    return (
      <button
        type="button"
        className={`check-circle${paid ? ' done' : late ? ' late' : ''}`}
        aria-label={`${paid ? paidLabel : todoLabel}: ${name}`}
        onClick={() => onChange(!paid)}
      >
        {paid ? <Icon name="ok" /> : null}
      </button>
    );
  }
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
