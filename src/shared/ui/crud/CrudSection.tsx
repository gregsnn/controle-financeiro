import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { ConfirmDelete } from './ConfirmDelete';
import { EntityFormModal, type EntityModalLabels } from './EntityFormModal';
import { EntityList } from './EntityList';
import { useEntityCrud, type UseEntityCrudOptions } from './useEntityCrud';

type SortMode = 'name' | 'value-asc' | 'value-desc';

export interface CrudSectionLabels {
  title: string;
  description: string;
  addLabel: string;
  emptyText: string;
  columns: readonly string[];
  modal: EntityModalLabels;
  delete: { title: string; message: (name: string) => string };
}

interface CrudSectionItem {
  id: string;
  name: string;
  amount?: number;
  installmentValue?: number;
}

export interface CrudRowControls<TItem> {
  openEdit: (item: TItem) => void;
  openDelete: (item: TItem) => void;
}

interface CrudSectionProps<
  TItem extends CrudSectionItem,
  TForm,
  TPayload,
> extends UseEntityCrudOptions<TItem, TForm, TPayload> {
  labels: CrudSectionLabels;
  items: TItem[];
  renderItem: (
    item: TItem,
    money: (value: number) => string,
    controls: CrudRowControls<TItem>
  ) => ReactNode;
  renderForm: (form: TForm, setForm: Dispatch<SetStateAction<TForm>>) => ReactNode;
  sortBy?: SortMode;
  topContent?: ReactNode;
  className?: string;
}

/** Lista + formulário em modal + confirmação de exclusão, no padrão único de CRUD. */
export function CrudSection<TItem extends CrudSectionItem, TForm, TPayload>({
  labels,
  items,
  renderItem,
  renderForm,
  sortBy = 'value-desc',
  topContent,
  className,
  ...crudOptions
}: CrudSectionProps<TItem, TForm, TPayload>) {
  const crud = useEntityCrud<TItem, TForm, TPayload>(crudOptions);

  return (
    <>
      <EntityList
        title={labels.title}
        description={labels.description}
        addLabel={labels.addLabel}
        onAddClick={crud.openCreate}
        items={items}
        emptyText={labels.emptyText}
        sortBy={sortBy}
        columns={[...labels.columns]}
        className={className}
        renderItem={(item, money) =>
          renderItem(item, money, { openEdit: crud.openEdit, openDelete: crud.openDelete })
        }
        topContent={topContent}
      />

      <ConfirmDelete
        item={crud.deleteTarget}
        title={labels.delete.title}
        message={labels.delete.message}
        onConfirm={crud.confirmDelete}
        onCancel={crud.cancelDelete}
      />

      <EntityFormModal
        open={crud.isOpen}
        mode={crud.mode}
        labels={labels.modal}
        onClose={crud.closeModal}
        onSubmit={crud.submit}
      >
        {renderForm(crud.form, crud.setForm)}
      </EntityFormModal>
    </>
  );
}
