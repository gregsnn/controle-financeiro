import { AddButton } from '../layout/PageHead';
import { CommitmentBoard, type CommitmentSource } from './CommitmentBoard';

interface SingleCommitmentBoardProps {
  source: CommitmentSource;
  focusId?: string;
  onOpenBill?: (cardId: string) => void;
}

/** Um tipo só (fixas, parcelas ou receitas): botão de criar, a grade e os diálogos. */
export function SingleCommitmentBoard({ source, focusId, onOpenBill }: SingleCommitmentBoardProps) {
  return (
    <>
      <AddButton label={source.addButton} onClick={source.openCreate} />
      <CommitmentBoard sources={[source]} focusId={focusId} onOpenBill={onOpenBill} />
      {source.modals}
    </>
  );
}
