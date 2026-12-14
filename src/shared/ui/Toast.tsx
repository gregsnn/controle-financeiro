import { useEffect } from 'react';

export interface ToastMessage {
  id: number;
  text: string;
  action?: { label: string; onClick: () => void };
}

interface ToastProps {
  message: ToastMessage | null;
  onDismiss: () => void;
  /** Tempo na tela, em ms (mais longo quando há "Desfazer"). */
  duration?: number;
}

/** Aviso curto acima da barra inferior, anunciado a leitores de tela. */
export function Toast({ message, onDismiss, duration }: ToastProps) {
  useEffect(() => {
    if (!message) return undefined;
    const timeout = window.setTimeout(onDismiss, duration ?? (message.action ? 8000 : 4000));
    return () => window.clearTimeout(timeout);
  }, [message, onDismiss, duration]);

  return (
    <div aria-live="polite" role="status">
      {message ? (
        <div className="toast">
          <span>{message.text}</span>
          {message.action ? (
            <button
              type="button"
              className="btn btn-text"
              onClick={() => {
                message.action?.onClick();
                onDismiss();
              }}
            >
              {message.action.label}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

let nextToastId = 1;
export const toastId = () => nextToastId++;
