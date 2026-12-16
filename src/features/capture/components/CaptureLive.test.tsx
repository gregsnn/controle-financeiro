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
  Q: 136.22,
  E: 2032.26,
  Ereal: 2032.26,
  diff: 151.94,
  startDay: 1,
  daysUsed: 14,
  r: 1.07,
  perDayPlan: 145.16,
  Vday: 61.4,
  cota: 132.07,
  leftToday: 70.67,
  leftTodayReceived: null,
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
  it('cabe no que pode gastar hoje: antes e depois de hoje e o por dia novo', () => {
    const live = liveImpact(draft({ amount: 30 }), margin, '2026-12-14')!;
    render(<CaptureLive before={live.before} after={live.after} />);
    expect(screen.getByRole('heading', { name: 'Se você salvar' })).toBeInTheDocument();
    expect(screen.getByText('Cabe no que você pode gastar hoje.')).toBeInTheDocument();
  });

  it('passa do que podia hoje: avisa quanto e que sobra menos por dia', () => {
    const live = liveImpact(draft({ amount: 230 }), margin, '2026-12-14')!;
    const { container } = render(<CaptureLive before={live.before} after={live.after} />);
    expect(screen.getByText(/Hoje passa do que podia em/)).toHaveTextContent(
      /Hoje passa do que podia em R\$\s159,33\. Nos próximos 17 dias, sobra menos por dia\./
    );
    expect(container.querySelector('.live.warn')).not.toBeNull();
  });

  it('falta no mês: muda o estado e pergunta se dá para esperar', () => {
    const live = liveImpact(draft({ amount: 2400 }), margin, '2026-12-14')!;
    const { container } = render(<CaptureLive before={live.before} after={live.after} />);
    expect(screen.getByText('Apertando → Estourou')).toBeInTheDocument();
    expect(
      screen.getByText(/Com este gasto, falta R\$\s84,20 no mês\. Dá para esperar\?/)
    ).toBeInTheDocument();
    expect(container.querySelector('.live.over')).not.toBeNull();
  });
});

describe('CaptureLive, por dia a partir de amanhã', () => {
  it('DADOS-20: mostra como o por dia a partir de amanhã encolhe (o mesmo Q da margem)', () => {
    const live = liveImpact(draft({ amount: 230 }), margin, '2026-12-14')!;
    render(<CaptureLive before={live.before} after={live.after} />);
    expect(
      screen.getByText('Pode gastar por dia (a partir de amanhã)').nextSibling
    ).toHaveTextContent(/R\$\s136,22\s*R\$\s122,69/);
  });
});
