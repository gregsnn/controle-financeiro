import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from './i18n';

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
  /** Para onde vai o foco ao fechar quando quem abriu não existe mais (TELAS-17). */
  returnFocus?: () => HTMLElement | null;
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
 * Cada diálogo também tem uma entrada no histórico (TELAS-20 / DADOS-37): o Voltar do
 * navegador ou do Android fecha só o diálogo de cima, sem trocar de tela.
 */
interface OpenModal {
  token: symbol;
  /** Id da entrada do diálogo no histórico. */
  historyId: number;
  /** Marca da entrada de baixo (voltar até ela fecha este diálogo). */
  baseId: number;
  /** Voltar do navegador com este diálogo no topo. */
  onBack: () => void;
}
const openModals: OpenModal[] = [];

/** Há algum diálogo aberto? O Ctrl+K do app não abre o Anotar por cima dele. */
export function isAnyModalOpen() {
  return openModals.length > 0;
}

/** Entrada do diálogo `id` (empurrada ao abrir). */
const MODAL_KEY = 'cfModal';
/** Entrada que estava embaixo do diálogo `id`: voltar até ela é o Voltar que fecha o diálogo. */
const BASE_KEY = 'cfBase';
let nextHistoryId = 1;
/** `history.back()` disparados pelo próprio app ao fechar um diálogo (o popstate é ignorado). */
let selfBacks = 0;
let listening = false;

const stateNumber = (key: string): number | null => {
  const state: unknown = window.history.state;
  if (state && typeof state === 'object' && key in state) {
    const value = (state as Record<string, unknown>)[key];
    return typeof value === 'number' ? value : null;
  }
  return null;
};

const withKey = (key: string, id: number) => {
  const base: unknown = window.history.state;
  return base && typeof base === 'object' ? { ...base, [key]: id } : { [key]: id };
};

/**
 * Marca a entrada atual como "embaixo do diálogo" e empurra a entrada do diálogo (mesmo
 * endereço). Um popstate que chega na entrada marcada é o Voltar; trocar o hash (que também
 * dispara popstate) cai numa entrada nova, sem marca, e não fecha nada.
 * Se a entrada atual é de um diálogo que acabou de fechar (ex.: "Nova conta" → "Conta
 * fixa"), ela é reaproveitada, para não sobrar um Voltar que não faz nada.
 */
function pushModalEntry(): { id: number; baseId: number } {
  const id = nextHistoryId++;
  const current = stateNumber(MODAL_KEY);
  if (current !== null && !openModals.some((entry) => entry.historyId === current)) {
    window.history.replaceState({ [MODAL_KEY]: id }, '');
    return { id, baseId: current };
  }
  window.history.replaceState(withKey(BASE_KEY, id), '');
  pushModalEntryFor(id);
  return { id, baseId: id };
}

/** Empurra (ou recoloca, no primeiro Voltar com texto) a entrada do diálogo. */
function pushModalEntryFor(id: number) {
  window.history.pushState({ [MODAL_KEY]: id }, '');
}

function onPopState() {
  if (selfBacks > 0) {
    selfBacks -= 1;
    return;
  }
  const top = openModals[openModals.length - 1];
  if (top) {
    if (stateNumber(BASE_KEY) === top.baseId) top.onBack();
    return;
  }
  // Entrada de um diálogo que fechou por outro caminho (ex.: abriu outro no lugar): pula.
  if (stateNumber(MODAL_KEY) !== null) window.history.back();
}

function listenToHistory() {
  if (listening) return;
  listening = true;
  window.addEventListener('popstate', onPopState);
}

/** Valores dos campos do diálogo, para saber se a pessoa digitou algo. */
const fieldSignature = (box: HTMLElement | null) =>
  box
    ? Array.from(box.querySelectorAll<HTMLInputElement>('input, textarea, select'))
        .map((field) =>
          field.type === 'checkbox' || field.type === 'radio' ? String(field.checked) : field.value
        )
        .join('\u0000')
    : '';

/** Onde estava o foco ao abrir: para achar o mesmo controle se ele for recriado. */
interface FocusKey {
  rowId: string | null;
  label: string;
}

const focusKeyOf = (element: HTMLElement | null): FocusKey | null =>
  element && element !== document.body
    ? {
        rowId: element.closest<HTMLElement>('[data-row-id]')?.dataset.rowId ?? null,
        label: element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '',
      }
    : null;

function findByKey(key: FocusKey | null): HTMLElement | null {
  if (!key) return null;
  if (key.rowId !== null) {
    const row = document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(key.rowId)}"]`);
    const main = row?.querySelector<HTMLElement>('.row-main');
    if (main) return main;
  }
  if (!key.label) return null;
  return (
    Array.from(document.querySelectorAll<HTMLElement>('button, a[href]')).find(
      (element) =>
        !element.closest('[inert], .modal-bg') &&
        (element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '') === key.label
    ) ?? null
  );
}

/**
 * TELAS-17: devolve o foco a quem abriu. Se ele sumiu (linha excluída, botão recriado),
 * procura o mesmo controle; senão o alvo da tela; senão o conteúdo principal, para o
 * próximo Tab não recomeçar do "Pular para o conteúdo".
 */
function restoreFocus(
  opener: HTMLElement | null,
  key: FocusKey | null,
  fallback?: () => HTMLElement | null
) {
  if (opener && opener !== document.body && document.contains(opener)) {
    opener.focus();
    return;
  }
  window.setTimeout(() => {
    const active = document.activeElement;
    if (active && active !== document.body && document.contains(active)) return;
    const target = findByKey(key) ?? fallback?.() ?? document.getElementById('conteudo') ?? null;
    target?.focus();
  }, 0);
}

const FOCUSABLE =
  'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/**
 * Diálogo modal: sheet no celular, caixa central no desktop. Foca o primeiro campo,
 * fecha com Escape, no fundo ou com o Voltar do navegador e devolve o foco a quem abriu.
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
  returnFocus,
}: ModalShellProps) {
  const titleId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const returnFocusRef = useRef(returnFocus);
  returnFocusRef.current = returnFocus;
  // Primeiro Voltar com algo digitado: o diálogo fica e avisa (TELAS-20).
  const [backNote, setBackNote] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement as HTMLElement | null;
    const openerKey = focusKeyOf(opener);
    setBackNote(false);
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
    // TELAS-20: uma entrada no histórico; o Voltar fecha só este diálogo.
    listenToHistory();
    const { id: historyId, baseId } = pushModalEntry();
    let poppedByBrowser = false;
    let warned = false;
    const initialFields = fieldSignature(box);
    const onBack = () => {
      if (!warned && fieldSignature(boxRef.current) !== initialFields) {
        // Algo foi digitado: o primeiro Voltar não descarta; avisa e devolve a entrada.
        warned = true;
        pushModalEntryFor(historyId);
        setBackNote(true);
        return;
      }
      poppedByBrowser = true;
      onCloseRef.current();
    };
    openModals.push({ token, historyId, baseId, onBack });
    const handleKeyDown = (event: KeyboardEvent) => {
      // Só o diálogo de cima: um Esc fecha um diálogo, não todos os empilhados.
      if (openModals[openModals.length - 1]?.token !== token) return;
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

    // TELAS-26: o diálogo é montado direto no <body>; todo o resto (o app, outros diálogos
    // abaixo) fica inerte e escondido do leitor de tela enquanto ele está aberto. A região de
    // anúncios (announce) continua viva.
    const layer = boxRef.current?.closest('.modal-bg');
    const restore: Array<() => void> = [];
    Array.from(layer?.parentElement?.children ?? []).forEach((sibling) => {
      if (sibling === layer || sibling.hasAttribute('inert')) return;
      if (sibling.hasAttribute('data-announcer') || sibling.tagName === 'SCRIPT') return;
      const hadHidden = sibling.getAttribute('aria-hidden');
      sibling.setAttribute('inert', '');
      sibling.setAttribute('aria-hidden', 'true');
      restore.push(() => {
        sibling.removeAttribute('inert');
        if (hadHidden === null) sibling.removeAttribute('aria-hidden');
        else sibling.setAttribute('aria-hidden', hadHidden);
      });
    });

    return () => {
      markModalActivity();
      const index = openModals.findIndex((entry) => entry.token === token);
      if (index >= 0) openModals.splice(index, 1);
      window.removeEventListener('keydown', handleKeyDown);
      restore.forEach((undo) => undo());
      restoreFocus(opener, openerKey, returnFocusRef.current);
      if (!poppedByBrowser) {
        // Fechou pelo app (Esc, Salvar, Cancelar): tira a entrada do histórico, a menos que
        // a tela tenha navegado nesse meio-tempo (aí a entrada fica e é pulada depois).
        window.setTimeout(() => {
          if (stateNumber(MODAL_KEY) === historyId) {
            selfBacks += 1;
            window.history.back();
          }
        }, 0);
      }
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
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
        {backNote ? (
          <p className="modal-backnote" role="alert">
            {t('modal.backAgain')}
          </p>
        ) : null}
        {children}
      </div>
    </div>,
    document.body
  );
}
