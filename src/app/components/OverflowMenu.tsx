import { useEffect, useId, useRef, useState } from 'react';
import { Icon, type IconName } from '../../shared/ui/icons/Icon';
import { t } from '../i18n';

interface OverflowMenuProps {
  onExport: () => void;
  onDownload: () => void;
  onImportFile: (file: File) => void;
  onReset: () => void;
}

/** Menu secundário: backup (link, arquivo), importar e apagar tudo. */
export function OverflowMenu({ onExport, onDownload, onImportFile, onReset }: OverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const items = () =>
      Array.from(rootRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    items()[0]?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (!rootRef.current?.contains(document.activeElement)) return;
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
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('pointerdown', handlePointer);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('pointerdown', handlePointer);
    };
  }, [open]);

  const item = (icon: IconName, label: string, onClick: () => void, danger = false) => (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={`menu-item${danger ? ' danger' : ''}`}
      onClick={() => {
        setOpen(false);
        onClick();
      }}
    >
      <Icon name={icon} />
      {label}
    </button>
  );

  return (
    <div className="overflow" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="iconbtn"
        aria-label={t('menu.open')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <Icon name="more" />
      </button>
      {open ? (
        <div className="menu" role="menu" id={menuId} aria-label={t('menu.open')}>
          {item('share', t('menu.export'), onExport)}
          {item('download', t('menu.download'), onDownload)}
          {item('file', t('menu.import'), () => fileRef.current?.click())}
          {item('trash', t('menu.reset'), onReset, true)}
        </div>
      ) : null}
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
