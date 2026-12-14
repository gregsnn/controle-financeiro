import type { MarginStatus } from '../../selectors/monthMargin';
import { Icon } from '../icons/Icon';
import { t } from './i18n';

interface PaceChipProps {
  status: MarginStatus;
  /** Texto no lugar do rótulo padrão do estado (ex.: "Sobrou" no mês fechado). */
  label?: string;
  /** Fundo da cor do estado (fora do herói, que já é colorido). */
  soft?: boolean;
}

/** Estado do mês: sempre cor + ícone + texto. */
export function PaceChip({ status, label, soft = false }: PaceChipProps) {
  return (
    <span className={`chip ${status}${soft ? ' soft' : ''}`}>
      <Icon name={status} />
      {label ?? t(`state.${status}`)}
    </span>
  );
}
