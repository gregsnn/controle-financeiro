import { useState, type FormEvent } from 'react';

export type CrudMode = 'create' | 'edit';

export interface EntityCrudActions<TPayload> {
  add: (payload: TPayload) => Promise<void> | void;
  update: (id: string, payload: TPayload) => Promise<void> | void;
  remove: (id: string) => Promise<void> | void;
}

export interface UseEntityCrudOptions<TItem extends { id: string }, TForm, TPayload> {
  actions: EntityCrudActions<TPayload>;
  /** Formulário vazio para "novo". */
  emptyForm: () => TForm;
  /** Formulário preenchido a partir do item (edição). */
  toForm: (item: TItem) => TForm;
  /** Payload a partir do formulário; `null` quando inválido. */
  fromForm: (form: TForm) => TPayload | null;
  /** Habilita o envio (validação rápida, sem montar o payload). */
  validate?: (form: TForm) => boolean;
  /** Depois de gravar com sucesso (ex.: salvar preferências). */
  onSaved?: (payload: TPayload, mode: CrudMode) => void;
}

/**
 * Padrão único de CRUD (lista, formulário em modal e confirmação de exclusão)
 * para fixas, variáveis, parcelas, receitas e cartões.
 */
export function useEntityCrud<TItem extends { id: string }, TForm, TPayload>({
  actions,
  emptyForm,
  toForm,
  fromForm,
  validate = () => true,
  onSaved,
}: UseEntityCrudOptions<TItem, TForm, TPayload>) {
  const [form, setForm] = useState<TForm>(emptyForm);
  const [modal, setModal] = useState<{ mode: CrudMode; itemId: string | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TItem | null>(null);

  const openCreate = () => {
    setForm(emptyForm());
    setModal({ mode: 'create', itemId: null });
  };

  const openEdit = (item: TItem) => {
    setForm(toForm(item));
    setModal({ mode: 'edit', itemId: item.id });
  };

  const closeModal = () => setModal(null);

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!modal || !validate(form)) return;
    const payload = fromForm(form);
    if (payload === null) return;
    if (modal.mode === 'edit' && modal.itemId) await actions.update(modal.itemId, payload);
    else await actions.add(payload);
    onSaved?.(payload, modal.mode);
    setModal(null);
    setForm(emptyForm());
  };

  const confirmDelete = async () => {
    if (deleteTarget) await actions.remove(deleteTarget.id);
    setDeleteTarget(null);
  };

  return {
    form,
    setForm,
    canSubmit: validate(form),
    isOpen: modal !== null,
    mode: modal?.mode ?? 'create',
    openCreate,
    openEdit,
    closeModal,
    submit,
    deleteTarget,
    openDelete: (item: TItem) => setDeleteTarget(item),
    cancelDelete: () => setDeleteTarget(null),
    confirmDelete,
  };
}
