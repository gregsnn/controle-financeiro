import { Moon, Sun, Zap } from 'lucide-react';
import { monthLabel } from '../../shared/lib/utils';
import { useFinanceActions, useFinanceSelector } from '../../shared/state/hooks';
import { selectTheme, selectViewDate } from '../../shared/state/selectors';
import { ExportButton } from './ExportButton';

interface AppHeaderProps {
  isCaptureOpen: boolean;
  onToggleCapture: () => void;
}

/** Topo: marca, navegação de meses e ações (captura, export, tema). */
export function AppHeader({ isCaptureOpen, onToggleCapture }: AppHeaderProps) {
  const viewDate = useFinanceSelector(selectViewDate);
  const theme = useFinanceSelector(selectTheme);
  const { changeMonth, setTheme } = useFinanceActions();
  const ThemeIcon = theme === 'dark' ? Sun : Moon;
  const nextThemeLabel = theme === 'dark' ? 'Claro' : 'Escuro';

  return (
    <header className="app-topbar">
      <div className="app-brand" aria-label="Controle Financeiro">
        <span className="app-brand-mark" aria-hidden="true"></span>
        <span>Controle Financeiro</span>
      </div>

      <div className="app-month-stepper" role="group" aria-label="Navegação de meses">
        <button
          className="month-step-btn month-step-btn--icon"
          type="button"
          onClick={() => changeMonth(-1)}
          aria-label="Mês anterior"
        >
          &lt;
        </button>
        <h2>{monthLabel(viewDate)}</h2>
        <button
          className="month-step-btn month-step-btn--icon"
          type="button"
          onClick={() => changeMonth(1)}
          aria-label="Próximo mês"
        >
          &gt;
        </button>
      </div>

      <div className="app-topbar-actions">
        <button
          className={`capture-toggle-btn ${isCaptureOpen ? 'active' : ''}`}
          type="button"
          aria-expanded={isCaptureOpen}
          aria-controls="quick-capture-panel"
          title="Abrir captura rápida (Ctrl/Cmd+K)"
          aria-label="Captura rápida"
          onClick={onToggleCapture}
        >
          <Zap size={14} strokeWidth={2.3} aria-hidden />
          <span className="btn-label">Captura</span>
        </button>
        <ExportButton />
        <button
          className="theme-btn"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label={`Mudar para tema ${nextThemeLabel}`}
          title={`Mudar para tema ${nextThemeLabel}`}
        >
          <ThemeIcon aria-hidden="true" className="theme-btn-icon" size={15} strokeWidth={2} />
        </button>
      </div>
    </header>
  );
}
