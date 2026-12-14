import { useEffect, useState, useSyncExternalStore } from 'react';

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
  const [engaged, setEngaged] = useState(false);
  const [hidden, setHidden] = useState(() => document.visibilityState === 'hidden');

  useEffect(() => {
    const onVisibility = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Com o ponteiro ou o foco no aviso, ou com a aba oculta, o tempo não corre (WCAG 2.2.1).
  const paused = engaged || hidden;
  useEffect(() => {
    if (!message || paused) return undefined;
    const timeout = window.setTimeout(onDismiss, duration ?? (message.action ? 15000 : 6000));
    return () => window.clearTimeout(timeout);
  }, [message, onDismiss, duration, paused]);

  useEffect(() => {
    if (!message) setEngaged(false);
  }, [message]);

  return (
    <div aria-live="polite" role="status">
      {message ? (
        <div
          className="toast"
          onMouseEnter={() => setEngaged(true)}
          onMouseLeave={() => setEngaged(false)}
          onFocus={() => setEngaged(true)}
          onBlur={() => setEngaged(false)}
        >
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

/*
 * Canal único de avisos: o shell renderiza um só <Toast> e qualquer tela publica nele.
 * Dois avisos em instâncias separadas ficavam um sobre o outro e o de baixo (com
 * "Desfazer") não recebia o toque.
 */
let current: ToastMessage | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** Mostra um aviso; o mais recente substitui o anterior. */
export function showToast(message: Omit<ToastMessage, 'id'>) {
  current = { ...message, id: toastId() };
  emit();
}

export function dismissToast() {
  current = null;
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Aviso atual do canal (para o único <Toast> do shell). */
export function useToastChannel(): ToastMessage | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => current
  );
}

/** O único <Toast> do app, ligado ao canal. */
export function ToastHost() {
  return <Toast message={useToastChannel()} onDismiss={dismissToast} />;
}
