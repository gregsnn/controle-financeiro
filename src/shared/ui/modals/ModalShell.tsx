import { useEffect, useId, useRef, type ReactNode } from 'react';

interface ModalShellProps {
  open: boolean;
  title: string;
  /** Título só para leitores de tela (o conteúdo já se apresenta, ex.: "Salvo: …"). */
  hideTitle?: boolean;
  onClose: () => void;
  /** Mensagem de status anunciada (região `role=status` persistente dentro do diálogo). */
  status?: string;
  children: ReactNode;
  /** Cor do cabeçalho (ex.: verde em "Nova receita"); sem ela, o cabeçalho neutro. */
  tone?: 'receita';
  /** Desenho ao lado do título, decorativo. */
  icon?: ReactNode;
}

/** Janela em que um toque logo depois de mexer no diálogo não conta como "fora dele". */
const GHOST_TAP_MS = 400;
let lastModalActivity = 0;

/**
 * Houve toque dentro de um diálogo, ou um diálogo fechou, há menos de `GHOST_TAP_MS`?
 * O segundo toque de um duplo toque cai no que ficou embaixo (o fundo de um diálogo que
 * encolheu, a barra "Anotar gasto" sob o botão do sheet que fechou) e não deve agir.
 */
export function isGhostTap(now = Date.now()) {
  return now - lastModalActivity < GHOST_TAP_MS;
}

const markModalActivity = () => {
  lastModalActivity = Date.now();
};

/**
 * Pilha dos diálogos abertos (TELAS-18): só o de cima responde ao Esc e prende o Tab,
 * e atalhos globais (Ctrl+K) não abrem outro diálogo por cima de um formulário.
 */
const openModals: symbol[] = [];

/** Há algum diálogo aberto? O Ctrl+K do app não abre o Anotar por cima dele. */
export function isAnyModalOpen() {
  return openModals.length > 0;
}

const FOCUSABLE =
  'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/**
 * Diálogo modal: sheet no celular, caixa central no desktop. Foca o primeiro campo,
 * fecha com Escape ou no fundo e devolve o foco a quem abriu.
 */
export function ModalShell({
  open,
  title,
  hideTitle = false,
  onClose,
  status = '',
  children,
  tone,
  icon,
}: ModalShellProps) {
  const titleId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement as HTMLElement | null;
    // Foco inicial: um alvo explícito, senão o primeiro controle que não seja destrutivo
    // (evita que um Enter a mais confirme "Apagar tudo" ou "Substituir").
    const box = boxRef.current;
    const candidates = box ? Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];
    const first =
      box?.querySelector<HTMLElement>('[data-autofocus]') ??
      candidates.find((element) => !element.matches('[data-destructive], .btn-del')) ??
      candidates[0];
    first?.focus();
    const token = Symbol('modal');
    openModals.push(token);
    const handleKeyDown = (event: KeyboardEvent) => {
      // Só o diálogo de cima: um Esc fecha um diálogo, não todos os empilhados.
      if (openModals[openModals.length - 1] !== token) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !boxRef.current) return;
      const focusable = Array.from(boxRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) => element.tabIndex >= 0 && !element.closest('[inert]')
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const firstElement = focusable[0];
      const lastElement = focusable[focusable.length - 1];
      const active = document.activeElement;
      const outside = !boxRef.current.contains(active);
      if (event.shiftKey && (active === firstElement || outside)) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && (active === lastElement || outside)) {
        event.preventDefault();
        firstElement.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    // O resto do app fica inerte (sem foco, sem leitor de tela) enquanto o diálogo está aberto.
    const layer = boxRef.current?.closest('.modal-bg');
    const restore: Array<() => void> = [];
    Array.from(layer?.parentElement?.children ?? []).forEach((sibling) => {
      if (sibling === layer || sibling.hasAttribute('inert')) return;
      sibling.setAttribute('inert', '');
      restore.push(() => sibling.removeAttribute('inert'));
    });

    return () => {
      markModalActivity();
      const index = openModals.lastIndexOf(token);
      if (index >= 0) openModals.splice(index, 1);
      window.removeEventListener('keydown', handleKeyDown);
      restore.forEach((undo) => undo());
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-bg">
      <div
        className="modal-fg"
        onClick={() => {
          if (!isGhostTap()) onClose();
        }}
        aria-hidden="true"
      ></div>
      <div
        className={tone ? `modal-box tone-${tone}` : 'modal-box'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={boxRef}
        onPointerDown={markModalActivity}
        onClick={markModalActivity}
      >
        <h2 className={hideTitle ? 'sr-only' : 'modal-title'} id={titleId}>
          {icon ? (
            <span className="modal-icon" aria-hidden="true">
              {icon}
            </span>
          ) : null}
          {title}
        </h2>
        <div className="sr-only" role="status" aria-live="polite">
          {status}
        </div>
        {children}
      </div>
    </div>
  );
}
