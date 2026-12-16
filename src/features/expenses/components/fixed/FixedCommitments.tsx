import { SingleCommitmentBoard } from '../../../../shared/ui/crud/SingleCommitmentBoard';
import { useFixedCommitments } from './useFixedCommitments';

/** Só as fixas do mês, na grade de Contas do mês. */
export function FixedCommitments({ focusId }: { focusId?: string }) {
  return <SingleCommitmentBoard source={useFixedCommitments()} focusId={focusId} />;
}
