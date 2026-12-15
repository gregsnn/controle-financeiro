import { useEffect, useId, useRef, type ReactNode } from 'react';
import { isAnyModalOpen, ModalShell } from '../modals';
import { t } from './i18n';
import './detail.css';

interface DetailPanelProps {
  /** Item aberto (`key` muda quando outro item é aberto); `null`: nada aberto. */
  item: { key: string; title: string } | null;
  onClose: () => void;
  /** Computador: painel fixo ao lado da lista. Celular: folha de baixo. */
  desktop: boolean;
  /** No computador, sem item aberto (ex.: "Escolha uma conta…" ou "Por categoria"). */
  placeholder?: ReactNode;
  tone?: 'receita';
  children?: ReactNode;
  className?: string;
  /** Leva o foco ao título quando abre (falso quando a tela abre um item sozinha). */
  focusOnOpen?: boolean;
}

/**
 * Detalhe de um item (TELAS-08): o mesmo jeito de abrir, editar e excluir em toda lista.
 * No computador é um painel fixo à direita: o foco vai para o título, Esc fecha e devolve o
 * foco à linha. No celular é uma folha de baixo (diálogo), com o mesmo conteúdo e a mesma
 * ordem: valor, dados, ação principal, Editar, Encerrar/Excluir.
 */
export function DetailPanel({
  item,
  onClose,
  desktop,
  placeholder = null,
  tone,
  children,
  className,
  focusOnOpen = true,
}: DetailPanelProps) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const key = item?.key ?? null;

  useEffect(() => {
    if (!desktop || key === null || !focusOnOpen) return;
    const active = document.activeElement as HTMLElement | null;
    if (active && !titleRef.current?.closest('aside')?.contains(active)) opener.current = active;
    titleRef.current?.focus({ preventScroll: true });
  }, [desktop, key, focusOnOpen]);

  const close = () => {
    onClose();
    const back = opener.current;
    opener.current = null;
    if (back && document.contains(back)) back.focus();
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  // USO-15: Esc fecha o painel mesmo com o foco fora dele (ex.: depois de salvar a correção,
  // quando o foco volta para a página). Com um diálogo aberto, o Esc é dele.
  useEffect(() => {
    if (!desktop || key === null) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || isAnyModalOpen()) return;
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [desktop, key]);

  if (!desktop) {
    return (
      <ModalShell open={item !== null} title={item?.title ?? ''} onClose={onClose} tone={tone}>
        <div className={`detail-sheet${className ? ` ${className}` : ''}`}>{children}</div>
      </ModalShell>
    );
  }
  if (!item) return <>{placeholder}</>;
  return (
    <aside
      className={`detail${tone ? ` tone-${tone}` : ''}${className ? ` ${className}` : ''}`}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        close();
      }}
    >
      <div className="detail-top">
        <h3 id={titleId} ref={titleRef} tabIndex={-1}>
          {item.title}
        </h3>
        <button
          type="button"
          className="btn btn-ghost detail-close"
          aria-label={t('detail.closeLabel', { name: item.title })}
          onClick={close}
        >
          {t('detail.close')}
        </button>
      </div>
      {children}
    </aside>
  );
}

interface DetailBodyProps {
  /** Linha acima do valor ("Conta fixa · Boleto", "Terça, 15 de dezembro"). */
  kicker?: ReactNode;
  amount?: ReactNode;
  /** Dados do item, como rótulo e valor. */
  rows?: ReadonlyArray<readonly [string, ReactNode]>;
  /** Conteúdo entre os dados e as ações (valor só deste mês, peso no mês…). */
  children?: ReactNode;
  /** Ação principal primeiro; depois Editar; por último Encerrar/Excluir. */
  actions?: ReactNode;
}

/** Corpo do detalhe, na mesma ordem em toda tela (TELAS-08). */
export function DetailBody({ kicker, amount, rows = [], children, actions }: DetailBodyProps) {
  return (
    <>
      {kicker ? <p className="detail-kicker">{kicker}</p> : null}
      {amount !== undefined ? <p className="amt num">{amount}</p> : null}
      {rows.length > 0 ? (
        <dl>
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {children}
      {actions ? <div className="acts">{actions}</div> : null}
    </>
  );
}
