import { CommitmentsScreen } from '../../features/commitments';
import { useFixedCommitments } from '../../features/expenses';
import { useInstallmentCommitments } from '../../features/installments';
import { useRevenueCommitments } from '../../features/revenues';

interface CommitmentsRouteProps {
  focusId?: string;
  createRevenue?: boolean;
  onOpenBill: (cardId: string) => void;
}

/** Contas do mês: junta fixas, parcelas e receitas (cada uma da sua feature) numa grade só. */
export function CommitmentsRoute({ focusId, createRevenue, onOpenBill }: CommitmentsRouteProps) {
  const fixed = useFixedCommitments();
  const installments = useInstallmentCommitments();
  const revenues = useRevenueCommitments();
  return (
    <CommitmentsScreen
      sources={[fixed, installments, revenues]}
      focusId={focusId}
      createKind={createRevenue ? 'receitas' : undefined}
      onOpenBill={onOpenBill}
    />
  );
}
