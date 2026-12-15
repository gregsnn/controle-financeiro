import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { formatBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import { useFinanceSelector } from '../../../shared/state/hooks';
import { selectViewMonth } from '../../../shared/state/selectors';
import { CategoryGlyph } from '../../../shared/ui/category/CategoryTile';
import {
  CommitmentBoard,
  type CommitmentKind,
  type CommitmentSource,
} from '../../../shared/ui/crud/CommitmentBoard';
import { AddButton, PageHead } from '../../../shared/ui/layout/PageHead';
import { ModalShell } from '../../../shared/ui/modals';
import { t } from '../i18n';

export type CommitmentSegment = 'tudo' | CommitmentKind;

const SEGMENTS: Array<{ id: CommitmentSegment; label: string }> = [
  { id: 'tudo', label: t('filter.all') },
  { id: 'fixas', label: t('filter.fixed') },
  { id: 'parcelas', label: t('filter.installments') },
  { id: 'receitas', label: t('filter.revenues') },
];

const CHOICES: Record<CommitmentKind, { label: string; hint: string; glyph: string }> = {
  fixas: { label: t('screen.chooseFixas'), hint: t('screen.chooseFixasHint'), glyph: 'casa' },
  parcelas: {
    label: t('screen.chooseParcelas'),
    hint: t('screen.chooseParcelasHint'),
    glyph: 'compras',
  },
  receitas: {
    label: t('screen.chooseReceitas'),
    hint: t('screen.chooseReceitasHint'),
    glyph: 'receita',
  },
};

const cents = (value: number) => Math.round(value * 100);

interface CommitmentsScreenProps {
  /** Fixas, parcelas e receitas, cada uma vinda da sua feature (montadas pelo shell). */
  sources: CommitmentSource[];
  /** Abre e mostra este item (linha clicada em Hoje). */
  focusId?: string;
  /** Abre o formulário de criação deste tipo ao chegar ("Adicionar receita"). */
  createKind?: CommitmentKind;
  /** "ver fatura ›" do grupo No cartão. */
  onOpenBill?: (cardId: string) => void;
}

/**
 * Contas do mês (antes Compromissos): título com "+ Nova conta", resumo único (entra, sai,
 * falta pagar, falta receber; TELAS-23), filtro Tudo/Fixas/Parcelas/Receitas com setas e a
 * grade de posições fixas (TELAS-03, 07, 24).
 */
export function CommitmentsScreen({
  sources,
  focusId,
  createKind,
  onOpenBill,
}: CommitmentsScreenProps) {
  const [segment, setSegment] = useState<CommitmentSegment>('tudo');
  const [choosing, setChoosing] = useState(false);
  const monthKey = useFinanceSelector(selectViewMonth);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const created = useRef(false);
  const sourceOf = (kind: CommitmentKind) => sources.find((source) => source.kind === kind);
  const createSource = createKind ? sourceOf(createKind) : undefined;

  useEffect(() => {
    if (!createSource || created.current) return;
    created.current = true;
    createSource.openCreate();
  }, [createSource]);

  const all = sources.flatMap((source) => source.entries);
  const sum = (list: typeof all) =>
    list.reduce((total, entry) => total + cents(entry.amount), 0) / 100;
  const ins = all.filter((entry) => entry.flow === 'in');
  const outs = all.filter((entry) => entry.flow === 'out');
  const apart = outs.filter((entry) => entry.state !== 'card');
  const onCard = outs.length - apart.length;
  const paidApart = apart.filter((entry) => entry.state === 'done').length;
  const tiles = [
    { id: 'in', label: t('summary.in'), value: sum(ins), tone: 'receita' },
    { id: 'out', label: t('summary.out'), value: sum(outs), tone: 'card' },
    {
      id: 'toPay',
      label: t('summary.toPay'),
      value: sum(apart.filter((entry) => entry.state !== 'done')),
      tone: 'late',
    },
    {
      id: 'toReceive',
      label: t('summary.toReceive'),
      value: sum(ins.filter((entry) => entry.state !== 'done')),
      tone: 'soon',
    },
  ];
  const countText =
    apart.length === 0
      ? onCard > 0
        ? t('summary.onlyCard', { card: onCard })
        : ''
      : onCard > 0
        ? t('summary.countCard', { paid: paidApart, count: apart.length, card: onCard })
        : t('summary.count', { paid: paidApart, count: apart.length });

  const counts: Record<CommitmentSegment, number> = {
    tudo: all.length,
    fixas: sourceOf('fixas')?.entries.length ?? 0,
    parcelas: sourceOf('parcelas')?.entries.length ?? 0,
    receitas: sourceOf('receitas')?.entries.length ?? 0,
  };
  const visible =
    segment === 'tudo' ? sources : sources.filter((source) => source.kind === segment);
  const current = segment === 'tudo' ? undefined : sourceOf(segment);
  const tabId = (id: CommitmentSegment) => `commit-tab-${id}`;

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = SEGMENTS.findIndex((item) => item.id === segment);
    const last = SEGMENTS.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowLeft'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    const id = SEGMENTS[next].id;
    setSegment(id);
    tabRefs.current[id]?.focus();
  };

  return (
    <div className="commitments">
      <PageHead
        title={t('screen.title')}
        action={
          current ? (
            <AddButton label={current.addButton} onClick={current.openCreate} />
          ) : (
            <AddButton
              label={t('screen.add')}
              hasPopup="dialog"
              onClick={() => setChoosing(true)}
            />
          )
        }
      />

      {counts.tudo === 0 ? (
        // USO-29: nada cadastrado: sem quadros de R$ 0,00 nem filtros com 0.
        <CommitmentBoard sources={sources} focusId={focusId} onOpenBill={onOpenBill} />
      ) : (
        <>
          <section
            className="csum-one"
            aria-label={t('summary.label', { month: formatMonthName(monthKey) })}
          >
            {tiles.map((tile) => (
              <div key={tile.id} className={`csum-tile ${tile.tone}`}>
                <span>{tile.label}</span>
                <b className="num">{formatBRL(tile.value)}</b>
              </div>
            ))}
          </section>
          {countText ? <p className="csum-count num">{countText}</p> : null}

          <div className="pills commit-tabs" role="tablist" aria-label={t('filter.label')}>
            {SEGMENTS.map((item) => (
              <button
                key={item.id}
                ref={(node) => {
                  tabRefs.current[item.id] = node;
                }}
                id={tabId(item.id)}
                type="button"
                role="tab"
                aria-selected={segment === item.id}
                aria-controls="commit-panel"
                tabIndex={segment === item.id ? 0 : -1}
                className={`tab-${item.id}`}
                onClick={() => setSegment(item.id)}
                onKeyDown={onTabKey}
              >
                <span className="pill-dot" aria-hidden="true" />
                {item.label}
                <span className="pill-count">{counts[item.id]}</span>
              </button>
            ))}
          </div>

          <div id="commit-panel" role="tabpanel" aria-labelledby={tabId(segment)}>
            <CommitmentBoard sources={visible} focusId={focusId} onOpenBill={onOpenBill} />
          </div>
        </>
      )}

      {sources.map((source) => (
        <Fragment key={source.kind}>{source.modals}</Fragment>
      ))}

      <ModalShell
        open={choosing}
        title={t('screen.chooseTitle')}
        onClose={() => setChoosing(false)}
      >
        <p className="choose-hint">{t('screen.chooseHint')}</p>
        <div className="choose-list">
          {sources.map((source) => {
            const choice = CHOICES[source.kind];
            return (
              <button
                key={source.kind}
                type="button"
                className="choose-item"
                onClick={() => {
                  setChoosing(false);
                  source.openCreate();
                }}
              >
                <span className={`choose-glyph is-${source.kind}`} aria-hidden="true">
                  <CategoryGlyph category={choice.glyph} />
                </span>
                <span className="choose-text">
                  <b>{choice.label}</b>
                  <span>{choice.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </ModalShell>
    </div>
  );
}
