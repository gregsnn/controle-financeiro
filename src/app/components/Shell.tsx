import type { ReactNode } from 'react';
import { useFinanceActions, useFinanceSelector } from '../../shared/state/hooks';
import { selectSaveFailed, selectTheme } from '../../shared/state/selectors';
import { useIsDesktop } from '../../shared/ui/hooks/useMediaQuery';
import { Icon } from '../../shared/ui/icons/Icon';
import { t } from '../i18n';
import type { RouteId } from '../navigation';
import { BottomNav } from './BottomNav';
import { MonthStepper } from './MonthStepper';
import { OverflowMenu } from './OverflowMenu';
import { SideNav } from './SideNav';
import './Shell.css';

interface ShellProps {
  route: RouteId;
  onNavigate: (id: RouteId) => void;
  /** Barra "Anotar gasto" (a mesma no dock do celular e no topo do desktop). */
  captureBar: (variant: 'dock' | 'desk') => ReactNode;
  menu: {
    onExport: () => void;
    onDownload: () => void;
    onImportFile: (file: File) => void;
    onReset: () => void;
  };
  children: ReactNode;
}

function ThemeButton() {
  const theme = useFinanceSelector(selectTheme);
  const { setTheme } = useFinanceActions();
  const toDark = theme !== 'dark';
  return (
    <button
      type="button"
      className="iconbtn"
      aria-label={toDark ? t('theme.toDark') : t('theme.toLight')}
      onClick={() => setTheme(toDark ? 'dark' : 'light')}
    >
      <Icon name={toDark ? 'moon' : 'sun'} />
    </button>
  );
}

/** Aviso fixo enquanto a gravação local estiver falhando (a fila tenta de novo). */
export function SaveErrorBanner() {
  const failed = useFinanceSelector(selectSaveFailed);
  if (!failed) return null;
  return (
    <p className="save-error" role="alert">
      <Icon name="warn" />
      {t('save.failed')}
    </p>
  );
}

/**
 * Celular: mês no topo, conteúdo rolando e, embaixo, "Anotar gasto" + quatro destinos.
 * Desktop (≥ 1024 px): menu lateral com mês e ritmo; captura no topo (Ctrl K).
 */
export function Shell({ route, onNavigate, captureBar, menu, children }: ShellProps) {
  const isDesktop = useIsDesktop();
  const skip = (
    <a className="skip" href="#conteudo">
      {t('app.skip')}
    </a>
  );
  const main = (
    <main id="conteudo" className="content" tabIndex={-1}>
      <SaveErrorBanner />
      {children}
    </main>
  );

  if (isDesktop) {
    return (
      <div className="shell is-desktop">
        {skip}
        <SideNav current={route} onNavigate={onNavigate} />
        <div className="shell-main">
          <header className="deskbar">
            {captureBar('desk')}
            <span className="deskbar-space"></span>
            <button type="button" className="btn btn-ghost" onClick={menu.onExport}>
              <Icon name="share" />
              {t('menu.export')}
            </button>
            <OverflowMenu {...menu} />
            <ThemeButton />
          </header>
          {main}
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      {skip}
      <header className="appbar">
        <MonthStepper />
        <div className="appbar-actions">
          <OverflowMenu {...menu} />
          <ThemeButton />
        </div>
      </header>
      {main}
      <div className="dock">
        {captureBar('dock')}
        <BottomNav current={route} onNavigate={onNavigate} />
      </div>
    </div>
  );
}
