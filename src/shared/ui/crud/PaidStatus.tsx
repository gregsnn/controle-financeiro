import { announce } from '../announce';
import { keepFocusNear } from '../focus';
import { Icon } from '../icons/Icon';
import { t } from './i18n';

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
  const toggle = (button: HTMLElement) => {
    const next = !paid;
    const nextLabel = `${next ? paidLabel : todoLabel}: ${name}`;
    // TELAS-31: o leitor de tela ouve o resultado ("Luz: Pago.").
    announce(next ? t('paid.on', { name, label: paidLabel }) : t('paid.off', { name }));
    // TELAS-17: a linha pode mudar de grupo (A pagar → Pagas); o foco segue o mesmo item.
    keepFocusNear(
      button,
      () =>
        Array.from(document.querySelectorAll<HTMLElement>('button')).find(
          (element) => element.getAttribute('aria-label') === nextLabel
        ) ?? null
    );
    onChange(next);
  };
  if (variant === 'circle') {
    return (
      <button
        type="button"
        className={`check-circle${paid ? ' done' : late ? ' late' : ''}`}
        aria-label={`${paid ? paidLabel : todoLabel}: ${name}`}
        onClick={(event) => toggle(event.currentTarget)}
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
      onClick={(event) => toggle(event.currentTarget)}
    >
      {paid ? <Icon name="ok" /> : null}
      {paid ? paidLabel : todoLabel}
    </button>
  );
}
