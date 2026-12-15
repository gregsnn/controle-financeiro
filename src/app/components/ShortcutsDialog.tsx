import { ModalShell } from '../../shared/ui/modals';
import { t, type AppMessageKey } from '../i18n';

/** Atalhos do teclado (USO-24): os mesmos que o App escuta, na ordem de uso. */
const SHORTCUTS: ReadonlyArray<readonly [string, AppMessageKey]> = [
  ['Ctrl K', 'shortcuts.capture'],
  ['1 · 2 · 3 · 4', 'shortcuts.screens'],
  ['← · →', 'shortcuts.month'],
  ['/', 'shortcuts.search'],
  ['E', 'shortcuts.edit'],
  ['Esc', 'shortcuts.close'],
  ['?', 'shortcuts.help'],
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ModalShell open={open} title={t('shortcuts.title')} onClose={onClose}>
      <p className="shortcuts-note">{t('shortcuts.note')}</p>
      <dl className="shortcuts">
        {SHORTCUTS.map(([keys, label]) => (
          <div key={label}>
            <dt>
              <kbd>{keys}</kbd>
            </dt>
            <dd>{t(label)}</dd>
          </div>
        ))}
      </dl>
      <div className="factions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          {t('shortcuts.done')}
        </button>
      </div>
    </ModalShell>
  );
}
