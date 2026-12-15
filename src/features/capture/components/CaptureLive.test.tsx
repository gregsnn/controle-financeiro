import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import type { CaptureDraft } from '../engine/types';
import { CaptureLive, liveImpact } from './CaptureLive';

// Livre de 4.500 em dezembro, 2.184,20 gastos até hoje (61,40 hoje), dia 14.
const margin: MonthMargin = {
  tense: 'current',
  status: 'warn',
  reason: 'normal',
  R: 7500,
  Rrec: 7500,
  toReceive: 0,
  F: 2380,
  P: 620,
  L: 4500,
  V: 2184.2,
  Vtoday: 2184.2,
  G: 0,
  S: 2315.8,
  D: 31,
  d: 14,
  dr: 18,
  Q: 128.66,
  E: 2032.26,
  r: 1.07,
  perDayPlan: 145.16,
  Vday: 61.4,
  cota: 132.07,
  leftToday: 70.67,
};

const draft = (
  fields: CaptureDraft['fields'],
  intent: CaptureDraft['intent'] = 'variableExpense'
) =>
  ({
    id: 'd',
    rawText: '',
    intent,
    confidence: 'high',
    warnings: [],
    fields,
    missingFields: [],
    alternatives: [],
  }) as CaptureDraft;

describe('liveImpact', () => {
  it('simula só gasto variável de hoje no mês corrente', () => {
    expect(liveImpact(draft({ amount: 30 }), margin, '2026-12-14')?.after.leftToday).toBe(40.67);
    expect(liveImpact(draft({ amount: 30, date: '2026-12-10' }), margin, '2026-12-14')).toBeNull();
    expect(liveImpact(draft({ amount: 30 }, 'installment'), margin, '2026-12-14')).toBeNull();
    expect(liveImpact(draft({}), margin, '2026-12-14')).toBeNull();
    expect(
      liveImpact(draft({ amount: 30 }), { ...margin, tense: 'past' }, '2026-12-14')
    ).toBeNull();
  });
});

describe('CaptureLive', () => {
  it('cabe na cota: antes e depois de hoje e a cota nova', () => {
    const live = liveImpact(draft({ amount: 30 }), margin, '2026-12-14')!;
    render(<CaptureLive before={live.before} after={live.after} />);
    expect(screen.getByRole('heading', { name: 'Se você salvar' })).toBeInTheDocument();
    expect(screen.getByText('Cabe no que sobrou de hoje.')).toBeInTheDocument();
  });

  it('passa da cota de hoje: avisa quanto e que os próximos dias encurtam', () => {
    const live = liveImpact(draft({ amount: 230 }), margin, '2026-12-14')!;
    const { container } = render(<CaptureLive before={live.before} after={live.after} />);
    expect(screen.getByText(/Hoje passa da cota em/)).toHaveTextContent(
      /Hoje passa da cota em R\$\s159,33\. Os próximos 17 dias ficam mais curtos\./
    );
    expect(container.querySelector('.live.warn')).not.toBeNull();
  });

  it('passa do livre do mês: muda o estado e pergunta se dá para esperar', () => {
    const live = liveImpact(draft({ amount: 2400 }), margin, '2026-12-14')!;
    const { container } = render(<CaptureLive before={live.before} after={live.after} />);
    expect(screen.getByText('Apertando → Estourou')).toBeInTheDocument();
    expect(screen.getByText(/Tem certeza de que não dá para esperar/)).toBeInTheDocument();
    expect(container.querySelector('.live.over')).not.toBeNull();
  });
});

describe('CaptureLive, cota dos próximos dias', () => {
  it('mostra como a cota dos dias seguintes encolhe', () => {
    const live = liveImpact(draft({ amount: 230 }), margin, '2026-12-14')!;
    render(<CaptureLive before={live.before} after={live.after} />);
    expect(screen.getByText('Cota dos próximos dias').nextSibling).toHaveTextContent(
      /R\$\s136,22\s*R\$\s122,69/
    );
  });
});
