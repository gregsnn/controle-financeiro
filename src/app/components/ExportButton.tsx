import { Link } from 'lucide-react';
import type { FinanceState } from '../../shared/domain/types';
import { generateExportLink } from '../../shared/lib/persistence/exportData';
import { useFinance } from '../../shared/state/FinanceContext';

export function ExportButton() {
  const finance = useFinance();

  const handleExport = async () => {
    try {
      const state: FinanceState = {
        currentDate: finance.currentDate,
        fixedExpenses: finance.fixedExpenses,
        variableExpenses: finance.variableExpenses,
        installments: finance.installments,
        revenues: finance.revenues,
        monthOverrides: finance.monthOverrides,
        settings: finance.settings,
        meta: finance.meta,
      };
      const link = await generateExportLink(state);
      const copied = await navigator.clipboard
        .writeText(link)
        .then(() => true)
        .catch(() => false);

      if (copied) {
        alert('Link copiado! Cole em outro navegador/guia para importar.');
      } else {
        prompt('Copie o link abaixo:', link);
      }

      const shouldTest = window.confirm(
        'Deseja abrir o link em uma nova aba para testar a importação?'
      );
      if (shouldTest) {
        window.open(link, '_blank');
      }
    } catch (err) {
      console.error('Erro ao exportar:', err);
      alert('Erro ao exportar. Verifique o console (F12).');
    }
  };

  return (
    <button
      type="button"
      onClick={handleExport}
      className="export-link-btn"
      title="Exportar dados via link"
      aria-label="Exportar dados via link"
    >
      <Link size={13} strokeWidth={2.2} aria-hidden />
      <span className="btn-label">Exportar Link</span>
    </button>
  );
}
