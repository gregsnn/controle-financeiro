import { useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { announce } from '../announce';
import { t as tBoard } from './i18n';

export type CrudMode = 'create' | 'edit';

const DEFAULT_INVALID_MESSAGE = 'Confira os campos: falta preencher algum dado obrigatório.';

/** Leva o foco ao primeiro campo vazio obrigatório ou inválido do formulário. */
function focusFirstInvalid(target: EventTarget | null | undefined) {
  if (!(target instanceof HTMLFormElement)) return;
  const fields = Array.from(
    target.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select, textarea')
  );
  const invalid =
    fields.find((field) => field.getAttribute('aria-invalid') === 'true') ??
    fields.find((field) => !field.checkValidity()) ??
    fields.find(
      (field) => field.type !== 'checkbox' && field.type !== 'radio' && !field.value.trim()
    );
  invalid?.focus();
}

/** Desfaz uma remoção (encerrar/excluir). */
export type UndoRemoval = () => void;

export interface EntityCrudActions<TPayload> {
  add: (payload: TPayload) => Promise<void> | void;
  update: (id: string, payload: TPayload) => Promise<void> | void;
  /** Pode devolver a função que desfaz a remoção (o "Desfazer" do aviso). */
  remove: (id: string) => Promise<void | UndoRemoval> | void | UndoRemoval;
}

export interface UseEntityCrudOptions<TItem extends { id: string }, TForm, TPayload> {
  actions: EntityCrudActions<TPayload>;
  /** Formulário vazio para "novo". */
  emptyForm: () => TForm;
  /** Formulário preenchido a partir do item (edição). */
  toForm: (item: TItem) => TForm;
  /** Payload a partir do formulário; `null` quando inválido. */
  fromForm: (form: TForm) => TPayload | null;
  /**
   * Validação antes de montar o payload: devolve a mensagem da primeira pendência
   * ("Informe um valor maior que zero.") ou `null` quando o formulário está ok.
   */
  validate?: (form: TForm) => string | null;
  /** Mensagem quando `fromForm` recusa o formulário sem uma pendência específica. */
  invalidMessage?: string;
  /** Depois de gravar com sucesso (ex.: salvar preferências). */
  onSaved?: (payload: TPayload, mode: CrudMode) => void;
}

const savedAnnouncement = (payload: unknown, mode: CrudMode) => {
  const name =
    payload && typeof payload === 'object' && 'name' in payload
      ? String((payload as { name: unknown }).name ?? '').trim()
      : '';
  if (!name) return tBoard('saved.plain');
  return tBoard(mode === 'edit' ? 'saved.edit' : 'saved.create', { name });
};

/**
 * Padrão único de CRUD (lista, formulário em modal e confirmação de exclusão)
 * para fixas, variáveis, parcelas, receitas e cartões.
 */
export function useEntityCrud<TItem extends { id: string }, TForm, TPayload>({
  actions,
  emptyForm,
  toForm,
  fromForm,
  validate = () => null,
  invalidMessage = DEFAULT_INVALID_MESSAGE,
  onSaved,
}: UseEntityCrudOptions<TItem, TForm, TPayload>) {
  const [form, setFormState] = useState<TForm>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  // Um segundo envio enquanto o primeiro grava (duplo clique, Enter repetido) é ignorado.
  const saving = useRef(false);
  const setForm: Dispatch<SetStateAction<TForm>> = (value) => {
    setError(null);
    setFormState(value);
  };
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

  const closeModal = () => {
    setError(null);
    setModal(null);
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!modal || saving.current) return;
    const pending = validate(form);
    const payload = pending === null ? fromForm(form) : null;
    if (payload === null) {
      setError(pending ?? invalidMessage);
      focusFirstInvalid(event?.currentTarget);
      return;
    }
    saving.current = true;
    try {
      if (modal.mode === 'edit' && modal.itemId) await actions.update(modal.itemId, payload);
      else await actions.add(payload);
      onSaved?.(payload, modal.mode);
      // TELAS-31: o leitor de tela ouve que salvou (o formulário fecha e some da tela).
      announce(savedAnnouncement(payload, modal.mode));
      setModal(null);
      setForm(emptyForm());
    } finally {
      saving.current = false;
    }
  };

  const confirmDelete = async (): Promise<UndoRemoval | undefined> => {
    const undo = deleteTarget ? await actions.remove(deleteTarget.id) : undefined;
    setDeleteTarget(null);
    return typeof undo === 'function' ? undo : undefined;
  };

  return {
    form,
    setForm,
    canSubmit: validate(form) === null,
    error,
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
