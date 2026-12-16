import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from '../../shared/ui/icons/Icon';
import { t } from '../i18n';

interface OverflowMenuProps {
  onExport: () => void;
  onDownload: () => void;
  onImportFile: (file: File) => void;
  onReset: () => void;
  /** Situação do backup (USO-22): linha do "Baixar backup" e lembrete quando atrasado. */
  backup?: { hint: string; due: boolean };
  /** Lista de atalhos (USO-24); só no computador. */
  onShortcuts?: () => void;
  /** Conta logada (modo com servidor): "Sair da conta", com o e-mail embaixo. */
  account?: { email: string; onLogout: () => void };
}

/** Menu secundário: backup (link, arquivo), importar, sair da conta e apagar tudo. */
export function OverflowMenu({
  onExport,
  onDownload,
  onImportFile,
  onReset,
  backup,
  onShortcuts,
  account,
}: OverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' });

  // TELAS-02: o menu abre por cima de tudo (fora da barra do topo) e sempre dentro da
  // tela: alinhado ao botão, deslocado para caber na largura e, sem espaço embaixo,
  // aberto para cima ou com rolagem.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const button = buttonRef.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (!button || !menu) return;
      const margin = 8;
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const viewportHeight = window.innerHeight;
      const width = Math.min(menu.offsetWidth, viewportWidth - margin * 2);
      const preferredLeft =
        button.left + width <= viewportWidth - margin ? button.left : button.right - width;
      const left = Math.max(margin, Math.min(preferredLeft, viewportWidth - margin - width));
      const height = menu.scrollHeight;
      const below = viewportHeight - button.bottom - margin - 4;
      const above = button.top - margin - 4;
      const openUp = height > below && above > below;
      const room = openUp ? above : below;
      setPosition({
        left,
        top: openUp ? Math.max(margin, button.top - 4 - Math.min(height, room)) : button.bottom + 4,
        maxHeight: Math.max(room, 120),
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const items = () =>
      Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    items()[0]?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      const inside = (node: Node | null) =>
        Boolean(rootRef.current?.contains(node) || menuRef.current?.contains(node));
      if (!inside(document.activeElement)) return;
      if (event.key === 'Tab') {
        // Padrão menu button (APG): Tab fecha o menu e segue a ordem a partir do botão.
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      const list = items();
      const index = list.indexOf(document.activeElement as HTMLElement);
      const target =
        event.key === 'ArrowDown'
          ? list[(index + 1) % list.length]
          : event.key === 'ArrowUp'
            ? list[(index - 1 + list.length) % list.length]
            : event.key === 'Home'
              ? list[0]
              : event.key === 'End'
                ? list[list.length - 1]
                : null;
      if (target) {
        event.preventDefault();
        target.focus();
      }
    };
    const handlePointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('pointerdown', handlePointer);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('pointerdown', handlePointer);
    };
  }, [open]);

  const item = (
    icon: IconName,
    label: string,
    onClick: () => void,
    danger = false,
    hint?: string,
    warn = false
  ) => (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={`menu-item${danger ? ' danger' : ''}${warn ? ' warn' : ''}`}
      onClick={() => {
        setOpen(false);
        onClick();
      }}
    >
      <Icon name={icon} />
      {hint ? (
        <span className="menu-text">
          {label}
          <small>{hint}</small>
        </span>
      ) : (
        label
      )}
    </button>
  );

  return (
    <div className="overflow" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`iconbtn${backup?.due ? ' has-dot' : ''}`}
        aria-label={t(backup?.due ? 'menu.openDue' : 'menu.open')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setPosition({ visibility: 'hidden' });
          setOpen((value) => !value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <Icon name="more" />
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              className="menu"
              role="menu"
              id={menuId}
              aria-label={t('menu.open')}
              style={position}
            >
              {item('share', t('menu.export'), onExport, false, t('menu.exportHint'))}
              {item(
                'download',
                t('menu.download'),
                onDownload,
                false,
                backup
                  ? backup.due
                    ? `${backup.hint}. ${t('backup.due')}`
                    : backup.hint
                  : undefined,
                backup?.due
              )}
              {item(
                'file',
                t('menu.import'),
                () => fileRef.current?.click(),
                false,
                t('menu.importHint')
              )}
              {onShortcuts
                ? item('list', t('menu.shortcuts'), onShortcuts, false, t('menu.shortcutsHint'))
                : null}
              {account
                ? item('logout', t('menu.logout'), account.onLogout, false, account.email)
                : null}
              {item('trash', t('menu.reset'), onReset, true)}
            </div>,
            document.body
          )
        : null}
      <input
        ref={fileRef}
        className="sr-only"
        type="file"
        accept="application/json,.json"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const [file] = Array.from(event.target.files ?? []);
          if (file) onImportFile(file);
          event.target.value = '';
        }}
      />
    </div>
  );
}
