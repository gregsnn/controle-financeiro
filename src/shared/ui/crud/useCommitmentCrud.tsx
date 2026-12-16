import { useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { ConfirmModal } from '../modals';
import { showToast } from '../Toast';
import { EntityFormModal, type EntityModalLabels } from './EntityFormModal';
import { useEntityCrud, type UndoRemoval, type UseEntityCrudOptions } from './useEntityCrud';

export interface CommitmentCrudLabels {
  modal: EntityModalLabels;
  closeConfirm: {
    title: (name: string) => string;
    message: (name: string) => string;
    confirm: string;
    cancel: string;
  };
  /** Aviso depois de encerrar ("Luz encerrada."), com Desfazer. */
  closed?: (name: string) => string;
  undo?: string;
  /** Excluir de vez um cadastro feito por engano (DADOS-18). */
  erase?: {
    action: string;
    title: (name: string) => string;
    message: (name: string) => string;
    confirm: string;
    cancel: string;
    done: (name: string) => string;
  };
}

interface Options<
  TItem extends { id: string; name: string },
  TForm,
  TPayload,
> extends UseEntityCrudOptions<TItem, TForm, TPayload> {
  labels: CommitmentCrudLabels;
  renderForm: (form: TForm, setForm: Dispatch<SetStateAction<TForm>>) => ReactNode;
  /** Exclui de vez; devolve a função que desfaz. */
  onErase?: (id: string) => UndoRemoval;
  modalTone?: 'receita';
  modalIcon?: ReactNode;
}

/**
 * Criar, editar, encerrar (com Desfazer) e excluir um compromisso: o formulário em modal e as
 * confirmações. Devolve as ações e os diálogos para montar onde a tela quiser.
 */
export function useCommitmentCrud<TItem extends { id: string; name: string }, TForm, TPayload>({
  labels,
  renderForm,
  onErase,
  modalTone,
  modalIcon,
  ...crudOptions
}: Options<TItem, TForm, TPayload>) {
  const crud = useEntityCrud<TItem, TForm, TPayload>(crudOptions);
  const [eraseTarget, setEraseTarget] = useState<TItem | null>(null);

  const modals = (
    <>
      <EntityFormModal
        open={crud.isOpen}
        mode={crud.mode}
        labels={labels.modal}
        onClose={crud.closeModal}
        onSubmit={crud.submit}
        error={crud.error}
        tone={modalTone}
        icon={modalIcon}
      >
        {renderForm(crud.form, crud.setForm)}
      </EntityFormModal>

      <ConfirmModal
        open={crud.deleteTarget !== null}
        title={labels.closeConfirm.title(crud.deleteTarget?.name ?? '')}
        message={labels.closeConfirm.message(crud.deleteTarget?.name ?? '')}
        confirmLabel={labels.closeConfirm.confirm}
        cancelLabel={labels.closeConfirm.cancel}
        onConfirm={async () => {
          const name = crud.deleteTarget?.name ?? '';
          const undo = await crud.confirmDelete();
          if (undo && labels.closed) {
            showToast({
              text: labels.closed(name),
              action: labels.undo ? { label: labels.undo, onClick: undo } : undefined,
            });
          }
        }}
        onCancel={crud.cancelDelete}
      />

      {labels.erase ? (
        <ConfirmModal
          open={eraseTarget !== null}
          title={labels.erase.title(eraseTarget?.name ?? '')}
          message={labels.erase.message(eraseTarget?.name ?? '')}
          confirmLabel={labels.erase.confirm}
          cancelLabel={labels.erase.cancel}
          onConfirm={() => {
            const target = eraseTarget;
            setEraseTarget(null);
            if (!target || !onErase || !labels.erase) return;
            const undo = onErase(target.id);
            showToast({
              text: labels.erase.done(target.name),
              action: labels.undo ? { label: labels.undo, onClick: undo } : undefined,
            });
          }}
          onCancel={() => setEraseTarget(null)}
        />
      ) : null}
    </>
  );

  return {
    openCreate: crud.openCreate,
    openEdit: crud.openEdit,
    askClose: crud.openDelete,
    askErase: (item: TItem) => setEraseTarget(item),
    modals,
  };
}
