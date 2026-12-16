import { useEffect, useId, useState, type ReactNode } from 'react';
import type { CardBillItem } from '../../domain/types';
import { formatBRL } from '../../lib/format/currency';
import { normalizeCardName } from '../../lib/i18n';
import { faceStyle } from '../cardFace/CardFaceView';
import { DetailPanel } from '../detail/DetailPanel';
import { useIsDesktop } from '../hooks/useMediaQuery';
import { Icon } from '../icons/Icon';
import { ExpandableRow } from '../list/ExpandableRow';
import { t } from './i18n';
import { PaidStatus } from './PaidStatus';
import './commitmentBoard.css';
import { sumMoney } from '../../lib/money';

export type CommitmentKind = 'fixas' | 'parcelas' | 'receitas';

/**
 * Situação de um compromisso no mês:
 * - `late` / `open`: a pagar à parte (atrasada ou não); `confirm`: receita a confirmar;
 * - `done`: paga ou recebida; `card`: entra na fatura de um cartão (só leitura, TELAS-07).
 */
export type CommitmentState = 'late' | 'open' | 'confirm' | 'done' | 'card';

export interface CommitmentEntry {
  id: string;
  kind: CommitmentKind;
  name: string;
  /** Valor do mês. */
  amount: number;
  flow: 'in' | 'out';
  /** Dia do mês (vencimento ou recebimento), para ordenar. */
  day: number | null;
  state: CommitmentState;
  /** No cartão: o cartão da fatura. */
  card?: CardBillItem | null;
  tile: ReactNode;
  subtitle?: ReactNode;
  /** Círculo de pago/recebido (nunca para o que está no cartão). */
  check?: {
    paid: boolean;
    late?: boolean;
    paidLabel: string;
    todoLabel: string;
    onChange: (paid: boolean) => void;
  };
  /** Corpo do detalhe (valor, dados, ação principal, Editar, Encerrar/Excluir). */
  detail: ReactNode;
  tone?: 'receita';
}

export interface CommitmentSource {
  kind: CommitmentKind;
  entries: CommitmentEntry[];
  /** Nome do tipo no "+ Nova conta" ("Conta fixa"). */
  addLabel: string;
  /** Rótulo completo do botão de criar ("Adicionar conta fixa"). */
  addButton: string;
  /** Texto quando o tipo não tem nada no mês. */
  empty: string;
  openCreate: () => void;
  /** Formulário e confirmações. */
  modals: ReactNode;
}

const TODO: CommitmentState[] = ['late', 'confirm', 'open'];
const rank = (entry: CommitmentEntry) => TODO.indexOf(entry.state);
const byDay = (a: CommitmentEntry, b: CommitmentEntry) =>
  (a.day ?? 99) - (b.day ?? 99) || a.name.localeCompare(b.name);

interface CommitmentBoardProps {
  sources: CommitmentSource[];
  /** Abre e mostra este item (linha clicada em Hoje). */
  focusId?: string;
  /** "ver fatura ›" do grupo No cartão. */
  onOpenBill?: (cardId: string) => void;
}

/**
 * Contas do mês (TELAS-03, 07, 08, 24): uma grade com posições fixas. À esquerda, "A pagar e a
 * receber" (atrasadas no topo, por data; só o que se paga à parte), "No cartão" (só leitura,
 * fora da contagem de pagas) e "Pagas e recebidas", recolhido. À direita, fixo, o detalhe do
 * item aberto. Abrir um item nunca move os grupos. No celular, o detalhe é uma folha de baixo.
 */
export function CommitmentBoard({ sources, focusId, onOpenBill }: CommitmentBoardProps) {
  const isDesktop = useIsDesktop();
  const [selectedId, setSelectedId] = useState<string | null>(focusId ?? null);
  const [showDone, setShowDone] = useState(false);
  const doneId = useId();
  useEffect(() => {
    if (focusId) setSelectedId(focusId);
  }, [focusId]);
  useEffect(() => {
    if (!focusId) return;
    document
      .querySelector<HTMLElement>(`[data-row-id="${CSS.escape(focusId)}"]`)
      ?.scrollIntoView?.({ block: 'center' });
  }, [focusId]);

  const entries = sources.flatMap((source) => source.entries);
  const selected = entries.find((entry) => entry.id === selectedId) ?? null;
  const todo = entries
    .filter((entry) => TODO.includes(entry.state))
    .sort((a, b) => rank(a) - rank(b) || byDay(a, b));
  const done = entries.filter((entry) => entry.state === 'done').sort(byDay);
  const onCard = entries.filter((entry) => entry.state === 'card');
  const cardGroups = new Map<string, { card: CardBillItem | null; rows: CommitmentEntry[] }>();
  onCard.sort(byDay).forEach((entry) => {
    const key = entry.card?.id ?? '';
    const group = cardGroups.get(key) ?? { card: entry.card ?? null, rows: [] };
    group.rows.push(entry);
    cardGroups.set(key, group);
  });
  const sum = (list: CommitmentEntry[]) => sumMoney(list.map((entry) => entry.amount));

  const row = (entry: CommitmentEntry) => (
    <ExpandableRow
      key={`${entry.kind}-${entry.id}`}
      rowId={entry.id}
      selected={entry.id === selectedId}
      tile={entry.tile}
      title={entry.name}
      subtitle={entry.subtitle}
      value={`${entry.flow === 'in' ? '+ ' : ''}${formatBRL(entry.amount)}`}
      showMore={false}
      expanded={false}
      onToggle={() => setSelectedId((current) => (current === entry.id ? null : entry.id))}
      trailing={
        entry.check && entry.state !== 'card' ? (
          <PaidStatus
            variant="circle"
            late={entry.check.late}
            paid={entry.check.paid}
            paidLabel={entry.check.paidLabel}
            todoLabel={entry.check.todoLabel}
            name={entry.name}
            onChange={entry.check.onChange}
          />
        ) : undefined
      }
    />
  );

  const onCardSection =
    onCard.length > 0 ? (
      <section
        className="list cgroup cgroup-card"
        aria-label={`${t('board.onCard')}, ${onCard.length}`}
      >
        <div className="cgroup-head">
          <span className="dot card" aria-hidden="true" />
          <h3>
            {t('board.onCard')}{' '}
            <span className="cgroup-count">
              · {t('board.onCardCount', { count: onCard.length })}
            </span>
          </h3>
          <span className="num">{formatBRL(sum(onCard))}</span>
        </div>
        <p className="cgroup-note">{t('board.onCardHint')}</p>
        {[...cardGroups.values()].map(({ card, rows }) => {
          const name = card ? normalizeCardName(card.name) : '';
          return (
            <div className="cgroup-bank" key={card?.id ?? 'none'}>
              <div className="cgroup-bank-head">
                {card ? (
                  <span className="tag bank" style={faceStyle(card.color, card.name)}>
                    {name}
                  </span>
                ) : null}
                <span className="num">{formatBRL(sum(rows))}</span>
                {card && onOpenBill ? (
                  <button
                    type="button"
                    className="btn btn-text cgroup-bill"
                    aria-label={t('board.seeBillOf', { name })}
                    onClick={() => onOpenBill(card.id)}
                  >
                    {t('board.seeBill')}
                    <Icon name="chev" />
                  </button>
                ) : null}
              </div>
              {rows.map(row)}
            </div>
          );
        })}
      </section>
    ) : null;
  const doneOpen = showDone || done.some((entry) => entry.id === selectedId);

  return (
    <div className={`cboard${isDesktop ? ' is-desktop' : ''}`}>
      <div className="cboard-list">
        {entries.length === 0 ? (
          <div className="list cgroup">
            <p className="empty">{sources.length === 1 ? sources[0].empty : t('board.empty')}</p>
          </div>
        ) : null}
        {entries.length === 0 ? null : (
          <section className="list cgroup" aria-label={`${t('board.toDo')}, ${todo.length}`}>
            <div className="cgroup-head">
              <span className="dot soon" aria-hidden="true" />
              <h3>
                {t('board.toDo')} <span className="cgroup-count">· {todo.length}</span>
              </h3>
            </div>
            {todo.length === 0 ? <p className="empty">{t('board.toDoEmpty')}</p> : null}
            {todo.map(row)}
          </section>
        )}

        {onCardSection}

        {done.length > 0 ? (
          <section
            className="list cgroup cgroup-done"
            aria-label={`${t('board.done')}, ${done.length}`}
          >
            <div className="cgroup-head">
              <span className="dot done" aria-hidden="true" />
              <h3>
                {t('board.done')} <span className="cgroup-count">· {done.length}</span>
              </h3>
              <button
                type="button"
                className="btn btn-text cgroup-toggle"
                aria-expanded={doneOpen}
                aria-controls={doneId}
                onClick={() => setShowDone((value) => !value)}
              >
                {doneOpen ? t('board.doneHide') : t('board.doneShow', { count: done.length })}
              </button>
            </div>
            <div id={doneId}>{doneOpen ? done.map(row) : null}</div>
          </section>
        ) : null}
      </div>

      <div className="cboard-side">
        <DetailPanel
          desktop={isDesktop}
          item={selected ? { key: `${selected.kind}-${selected.id}`, title: selected.name } : null}
          onClose={() => setSelectedId(null)}
          tone={selected?.tone}
          placeholder={
            entries.length === 0 ? null : <p className="detail-placeholder">{t('board.pick')}</p>
          }
        >
          {selected?.detail}
        </DetailPanel>
      </div>
    </div>
  );
}
