import { useEffect, useId, useRef, type ReactNode } from 'react';

interface ModalShellProps {
  open: boolean;
  title: string;
  /** Título só para leitores de tela (o conteúdo já se apresenta, ex.: "Salvo: …"). */
  hideTitle?: boolean;
  onClose: () => void;
  children: ReactNode;
}

const FOCUSABLE =
  'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/**
 * Diálogo modal: sheet no celular, caixa central no desktop. Foca o primeiro campo,
 * fecha com Escape ou no fundo e devolve o foco a quem abriu.
 */
export function ModalShell({ open, title, hideTitle = false, onClose, children }: ModalShellProps) {
  const titleId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement as HTMLElement | null;
    const first = boxRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-bg">
      <div className="modal-fg" onClick={onClose} aria-hidden="true"></div>
      <div
        className="modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={boxRef}
      >
        <h2 className={hideTitle ? 'sr-only' : 'modal-title'} id={titleId}>
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
