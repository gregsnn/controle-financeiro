import {
  useEffect,
  useId,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { formatBRL } from '../../lib/format/currency';
import { Icon } from '../icons/Icon';
import { ExpandableRow } from '../list/ExpandableRow';
import { ConfirmModal } from '../modals';
import { EntityFormModal, type EntityModalLabels } from './EntityFormModal';
import { showToast } from '../Toast';
import { useEntityCrud, type UndoRemoval, type UseEntityCrudOptions } from './useEntityCrud';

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

export interface CommitmentRowView {
  tile: ReactNode;
  subtitle?: ReactNode;
  value?: ReactNode;
  /** Controle fora da área de toque principal (status de pagamento). */
  trailing?: ReactNode;
  /** Conteúdo extra nas ações abertas (ex.: valor só deste mês). */
  extra?: ReactNode;
  /** Grupo de urgência da linha (ver `groups`). */
  group?: string;
  /** Valor do mês, para o total do grupo e o resumo. */
  amount?: number;
}

export type CommitmentGroupTone = 'late' | 'soon' | 'card' | 'later' | 'done' | 'brand' | 'receita';

export interface CommitmentGroup {
  id: string;
  /** Título do grupo na lista ("Atrasadas"). */
  title: string;
  /** Rótulo curto no resumo do topo ("Em 7 dias"). */
  tile: string;
  tone: CommitmentGroupTone;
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
  /** Grupos, na ordem em que aparecem; sem eles, uma lista só. */
  groups?: CommitmentGroup[];
  /** Texto do resumo sob a barra ("R$ 1.567,84 no mês"). */
  summaryNote?: ReactNode;
  /** Quarto quadro do resumo, só no computador ("Total do mês"). */
  summaryTotal?: string;
  /** Cor e desenho do cabeçalho do formulário (receitas em verde). */
  modalTone?: 'receita';
  modalIcon?: ReactNode;
  /** Item pode ser excluído de vez (cadastro recente), além de encerrado. */
  canErase?: (item: TItem) => boolean;
  /** Exclui de vez; devolve a função que desfaz. */
  onErase?: (id: string) => UndoRemoval;
  /** Abre e mostra este item ao montar (linha clicada em Hoje, TELAS-01). */
  focusId?: string;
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
  groups,
  summaryNote,
  summaryTotal,
  modalTone,
  modalIcon,
  canErase,
  onErase,
  focusId,
  ...crudOptions
}: CommitmentListProps<TItem, TForm, TPayload>) {
  const crud = useEntityCrud<TItem, TForm, TPayload>(crudOptions);
  const [openId, setOpenId] = useState<string | null>(focusId ?? null);
  const listRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!focusId) return;
    const rows = listRef.current?.querySelectorAll<HTMLElement>('[data-row-id]') ?? [];
    Array.from(rows)
      .find((row) => row.dataset.rowId === focusId)
      ?.scrollIntoView?.({ block: 'center' });
  }, [focusId]);
  const [eraseTarget, setEraseTarget] = useState<TItem | null>(null);
  const autoCreated = useRef(false);
  const { openCreate } = crud;

  useEffect(() => {
    if (autoCreate && !autoCreated.current) {
      autoCreated.current = true;
      openCreate();
    }
  }, [autoCreate, openCreate]);

  const headingId = useId();
  const views = items.map((item) => ({ item, view: renderRow(item) }));
  const renderItem = ({ item, view }: (typeof views)[number]) => (
    <ExpandableRow
      key={item.id}
      rowId={item.id}
      selected={item.id === focusId}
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
      <button type="button" className="btn btn-danger" onClick={() => crud.openDelete(item)}>
        {labels.close}
      </button>
      {labels.erase && onErase && canErase?.(item) ? (
        <button type="button" className="btn btn-danger" onClick={() => setEraseTarget(item)}>
          {labels.erase.action}
        </button>
      ) : null}
    </ExpandableRow>
  );
  const addButton = (
    <button type="button" className="list-add" onClick={crud.openCreate}>
      <Icon name="plus" />
      {labels.add}
    </button>
  );
  const filled = (groups ?? [])
    .map((group) => {
      const rows = views.filter(({ view }) => view.group === group.id);
      const sum = rows.reduce((total, { view }) => total + Math.round((view.amount ?? 0) * 100), 0);
      return { group, rows, total: sum / 100 };
    })
    .filter(({ rows }) => rows.length > 0);
  const grand = filled.reduce((total, { total: value }) => total + value, 0);

  return (
    <section
      ref={listRef}
      aria-labelledby={headingId}
      className={groups ? 'clist grouped' : 'clist'}
    >
      <div className={groups ? 'sec sr-only' : 'sec'}>
        <h3 id={headingId}>{labels.title}</h3>
        <span className="tot">{total}</span>
      </div>
      {groups ? (
        <>
          {filled.length > 0 ? (
            <div className="csum">
              <div className="csum-tiles">
                {filled.slice(0, 3).map(({ group, total: value }) => (
                  <div key={group.id} className={`csum-tile ${group.tone}`}>
                    <span>{group.tile}</span>
                    <b className="num">{formatBRL(value)}</b>
                  </div>
                ))}
                {summaryTotal ? (
                  <div className="csum-tile total">
                    <span>{summaryTotal}</span>
                    <b className="num">{formatBRL(grand)}</b>
                  </div>
                ) : null}
              </div>
              <div className="csum-bar" aria-hidden="true">
                {filled.map(({ group, total: value }) => (
                  <span
                    key={group.id}
                    className={group.tone}
                    style={{ width: `${grand > 0 ? (value / grand) * 100 : 0}%` }}
                  />
                ))}
              </div>
              {summaryNote ? <p className="csum-note">{summaryNote}</p> : null}
            </div>
          ) : null}
          {items.length === 0 ? (
            <div className="list">
              <p className="empty">{labels.empty}</p>
            </div>
          ) : null}
          <div className="cgroups">
            {filled.map(({ group, rows, total: value }) => (
              <section
                key={group.id}
                className="list cgroup"
                aria-label={`${group.title}, ${rows.length}`}
              >
                <div className="cgroup-head">
                  <span className={`dot ${group.tone}`} aria-hidden="true" />
                  <h4>
                    {group.title} <span className="cgroup-count">· {rows.length}</span>
                  </h4>
                  <span className="num">{formatBRL(value)}</span>
                </div>
                {rows.map(renderItem)}
              </section>
            ))}
          </div>
          <div className="list cgroup-add">{addButton}</div>
        </>
      ) : (
        <div className="list">
          {items.length === 0 ? <p className="empty">{labels.empty}</p> : null}
          {views.map(renderItem)}
          {addButton}
        </div>
      )}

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
          setOpenId(null);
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
            setOpenId(null);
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
    </section>
  );
}
