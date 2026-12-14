import {
  useEffect,
  useId,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { Icon } from '../icons/Icon';
import { ExpandableRow } from '../list/ExpandableRow';
import { ConfirmModal } from '../modals';
import { EntityFormModal, type EntityModalLabels } from './EntityFormModal';
import { useEntityCrud, type UseEntityCrudOptions } from './useEntityCrud';

export interface CommitmentListLabels {
  title: string;
  add: string;
  empty: string;
  edit: string;
  close: string;
  modal: EntityModalLabels;
  closeConfirm: {
    title: (name: string) => string;
    message: (name: string) => string;
    confirm: string;
    cancel: string;
  };
}

export interface CommitmentRowView {
  tile: ReactNode;
  subtitle?: ReactNode;
  value?: ReactNode;
  /** Controle fora da área de toque principal (status de pagamento). */
  trailing?: ReactNode;
  /** Conteúdo extra nas ações abertas (ex.: valor só deste mês). */
  extra?: ReactNode;
}

interface CommitmentListProps<
  TItem extends { id: string; name: string },
  TForm,
  TPayload,
> extends UseEntityCrudOptions<TItem, TForm, TPayload> {
  labels: CommitmentListLabels;
  items: TItem[];
  /** Resumo à direita do título (total, quantos pagos). */
  total: ReactNode;
  renderRow: (item: TItem) => CommitmentRowView;
  renderForm: (form: TForm, setForm: Dispatch<SetStateAction<TForm>>) => ReactNode;
  /** Abre o formulário de criação ao montar (ex.: "Adicionar receita" vindo de Hoje). */
  autoCreate?: boolean;
}

/**
 * Lista de compromissos (fixas, parcelas, receitas) no padrão único de CRUD:
 * linha que abre Editar/Encerrar, formulário em modal e confirmação na interface.
 */
export function CommitmentList<TItem extends { id: string; name: string }, TForm, TPayload>({
  labels,
  items,
  total,
  renderRow,
  renderForm,
  autoCreate = false,
  ...crudOptions
}: CommitmentListProps<TItem, TForm, TPayload>) {
  const crud = useEntityCrud<TItem, TForm, TPayload>(crudOptions);
  const [openId, setOpenId] = useState<string | null>(null);
  const autoCreated = useRef(false);
  const { openCreate } = crud;

  useEffect(() => {
    if (autoCreate && !autoCreated.current) {
      autoCreated.current = true;
      openCreate();
    }
  }, [autoCreate, openCreate]);

  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <div className="sec">
        <h3 id={headingId}>{labels.title}</h3>
        <span className="tot">{total}</span>
      </div>
      <div className="list">
        {items.length === 0 ? <p className="empty">{labels.empty}</p> : null}
        {items.map((item) => {
          const view = renderRow(item);
          return (
            <ExpandableRow
              key={item.id}
              tile={view.tile}
              title={item.name}
              subtitle={view.subtitle}
              value={view.value}
              trailing={view.trailing}
              showMore={!view.trailing}
              expanded={openId === item.id}
              onToggle={() => setOpenId((current) => (current === item.id ? null : item.id))}
            >
              {view.extra}
              <button type="button" className="btn btn-ghost" onClick={() => crud.openEdit(item)}>
                {labels.edit}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => crud.openDelete(item)}
              >
                {labels.close}
              </button>
            </ExpandableRow>
          );
        })}
        <button type="button" className="list-add" onClick={crud.openCreate}>
          <Icon name="plus" />
          {labels.add}
        </button>
      </div>

      <EntityFormModal
        open={crud.isOpen}
        mode={crud.mode}
        labels={labels.modal}
        onClose={crud.closeModal}
        onSubmit={crud.submit}
        error={crud.error}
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
          await crud.confirmDelete();
          setOpenId(null);
        }}
        onCancel={crud.cancelDelete}
      />
    </section>
  );
}
