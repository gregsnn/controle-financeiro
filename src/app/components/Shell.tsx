import type { ReactNode } from 'react';
import { useFinanceActions, useFinanceSelector } from '../../shared/state/hooks';
import { selectSaveFailed, selectTheme } from '../../shared/state/selectors';
import { useIsDesktop } from '../../shared/ui/hooks/useMediaQuery';
import { Icon } from '../../shared/ui/icons/Icon';
import { t } from '../i18n';
import type { RouteId } from '../navigation';
import { useSession } from '../../features/auth';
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
    backup?: { hint: string; due: boolean };
    onShortcuts?: () => void;
    onImportFile: (file: File) => void;
    onReset: () => void;
    account?: { email: string; onLogout: () => void };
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

/** Aviso fixo enquanto a gravação estiver falhando (a fila tenta de novo). */
export function SaveErrorBanner() {
  const failed = useFinanceSelector(selectSaveFailed);
  const server = useSession() !== null;
  if (!failed) return null;
  return (
    <p className="save-error" role="alert">
      <Icon name="warn" />
      {t(server ? 'save.failedServer' : 'save.failed')}
    </p>
  );
}

/**
 * Celular: mês no topo, conteúdo rolando e, embaixo, "Anotar gasto" + quatro destinos.
 * Desktop (≥ 1024 px): menu lateral com captura (Ctrl K), mês, destinos e ritmo.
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
        <SideNav
          current={route}
          onNavigate={onNavigate}
          capture={captureBar('desk')}
          actions={
            <>
              <OverflowMenu {...menu} />
              <ThemeButton />
            </>
          }
        />
        <div className="shell-main">{main}</div>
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
