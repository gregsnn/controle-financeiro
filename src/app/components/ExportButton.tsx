import { Link } from 'lucide-react';
import { generateExportLink } from '../../shared/persistence/backup/exportData';
import { useFinanceStore } from '../../shared/state/hooks';

export function ExportButton() {
  // Lê o store só no clique: o botão não re-renderiza a cada edição.
  const store = useFinanceStore();

  const handleExport = async () => {
    try {
      const link = await generateExportLink(store.getState().data, store.actions.flush);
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
