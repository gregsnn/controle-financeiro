import { ConfirmModal } from '../modals';

interface ConfirmDeleteProps<TItem extends { name: string }> {
  item: TItem | null;
  title: string;
  message: (name: string) => string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/** Confirmação de exclusão padrão (aberta quando há `item`). */
export function ConfirmDelete<TItem extends { name: string }>({
  item,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDeleteProps<TItem>) {
  return (
    <ConfirmModal
      open={item !== null}
      title={title}
      message={message(item?.name ?? '')}
      confirmLabel={confirmLabel}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
