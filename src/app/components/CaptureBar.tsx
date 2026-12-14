import { Icon } from '../../shared/ui/icons/Icon';
import { isGhostTap } from '../../shared/ui/modals';

interface CaptureBarProps {
  label: string;
  example: string;
  photoLabel: string;
  shortcut?: string;
  onOpen: () => void;
  onPhoto: () => void;
}

/** Barra "Anotar gasto": um toque abre o sheet de captura; a câmera lê um cupom. */
export function CaptureBar({
  label,
  example,
  photoLabel,
  shortcut,
  onOpen,
  onPhoto,
}: CaptureBarProps) {
  // A barra fica sob o botão principal dos sheets: o 2º toque de um duplo toque em
  // "Adicionar" cairia aqui depois que o sheet fecha.
  const guard = (action: () => void) => () => {
    if (!isGhostTap()) action();
  };
  return (
    <div className="capture">
      <button
        type="button"
        className="capture-open"
        onClick={guard(onOpen)}
        aria-keyshortcuts="Control+K"
      >
        <span className="ph">
          <b>{label}</b>
          <span className="ex">{example}</span>
        </span>
        {shortcut ? <kbd>{shortcut}</kbd> : null}
      </button>
      <button type="button" className="cam" onClick={guard(onPhoto)} aria-label={photoLabel}>
        <Icon name="cam" />
      </button>
    </div>
  );
}
