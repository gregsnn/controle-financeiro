import { Icon } from '../../shared/ui/icons/Icon';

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
  return (
    <div className="capture">
      <button type="button" className="capture-open" onClick={onOpen} aria-keyshortcuts="Control+K">
        <span className="ph">
          <b>{label}</b>
          {example}
        </span>
        {shortcut ? <kbd>{shortcut}</kbd> : null}
      </button>
      <button type="button" className="cam" onClick={onPhoto} aria-label={photoLabel}>
        <Icon name="cam" />
      </button>
    </div>
  );
}
