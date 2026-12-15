import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import { CaptureImpact, isWorse } from './CaptureImpact';

const before: MonthMargin = {
  tense: 'current',
  status: 'ok',
  reason: 'normal',
  R: 8700,
  Rrec: 8700,
  toReceive: 0,
  F: 2475.8,
  P: 730,
  L: 5494.2,
  V: 2184.2,
  Vtoday: 2184.2,
  G: 0,
  S: 3310,
  D: 31,
  d: 14,
  dr: 18,
  Q: 194.71,
  E: 2481.25,
  Ereal: 2481.25,
  diff: -297.05,
  startDay: 1,
  daysUsed: 14,
  r: 0.88,
  perDayPlan: 177.23,
  Vday: 0,
  cota: 183.89,
  leftToday: 183.89,
  leftTodayReceived: null,
};

const renderImpact = (after: Partial<MonthMargin>, props: Record<string, unknown> = {}) => {
  const handlers = { onUndo: vi.fn(), onAnother: vi.fn() };
  render(
    <CaptureImpact
      before={before}
      after={{ ...before, ...after }}
      monthKey="2026-12"
      saved="Mercado, R$ 230,00 em 3x no Nubank"
      note="Só a parcela de R$ 76,67 pesa em dezembro."
      canUndo
      {...handlers}
      {...props}
    />
  );
  return handlers;
};

describe('CaptureImpact', () => {
  it('DADOS-20: mostra o que foi salvo, a sobra e os mesmos "pode gastar hoje" e "por dia a partir de amanhã" da prévia', () => {
    const { onUndo, onAnother } = renderImpact({ P: 806.67, L: 5417.53, S: 3233.33, Q: 179.63 });

    expect(screen.getByText('Salvo: Mercado, R$ 230,00 em 3x no Nubank')).toBeInTheDocument();
    expect(screen.getByText(/^Sobra do mês: R\$\s3\.233,33$/)).toBeInTheDocument();
    expect(
      screen.getByText(/^Pode gastar hoje: R\$\s183,89 · por dia, a partir de amanhã: R\$\s179,63$/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /^Antes: sobra de R\$\s3\.310,00 e R\$\s194,71 por dia a partir de amanhã\. Só a parcela de R\$ 76,67 pesa em dezembro\.$/
      )
    ).toBeInTheDocument();
    // Sem piora: só o chip do estado (ícone + texto), sem aviso.
    expect(screen.getByText('No ritmo')).toBeInTheDocument();
    expect(screen.queryByText(/Seu mês passou/)).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Gasto de/ })).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Anotar outro' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anotar outro' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onAnother).toHaveBeenCalledTimes(1);
  });

  it('avisa quando o estado do mês piora, com quanto passou do previsto (DADOS-22: conta a fatura)', () => {
    renderImpact(
      {
        status: 'warn',
        V: 2580,
        Vtoday: 2580,
        G: 50,
        E: 2481.25,
        diff: 148.75,
        S: 2864.2,
        Q: 168.48,
        r: 1.06,
      },
      { note: undefined, saved: 'Jantar, R$ 180,00 no Pix' }
    );

    expect(screen.getByText(/Seu mês passou/).closest('.notice')).toHaveTextContent(
      /Seu mês passou de No ritmo para Apertando\. Você está R\$\s148,75 acima do previsto até hoje\./
    );
  });

  it('mês estourado: "Falta no mês" sem sinal e sem valor por dia', () => {
    const { container } = render(
      <CaptureImpact
        before={before}
        after={{ ...before, status: 'over', V: 5800, Vtoday: 5800, S: -305.8, Q: 0, r: 2.3 }}
        monthKey="2026-12"
        saved="Viagem, R$ 3.615,80"
        canUndo
        onUndo={vi.fn()}
        onAnother={vi.fn()}
      />
    );

    expect(screen.getByText(/^Falta no mês: R\$\s305,80$/)).toBeInTheDocument();
    expect(container.querySelector('.impact-per')).toBeNull();
    expect(screen.getByText(/Seu mês passou/).closest('.notice')).toHaveTextContent(
      'Seu mês passou de No ritmo para Estourou.'
    );
  });

  it('sem receita: explica em vez de mostrar régua; sem Desfazer quando nada foi criado', () => {
    render(
      <CaptureImpact
        before={{ ...before, status: 'neutral', reason: 'noRevenue' }}
        after={{ ...before, status: 'neutral', reason: 'noRevenue' }}
        monthKey="2026-12"
        saved="Fatura de cartão"
        canUndo={false}
        onUndo={vi.fn()}
        onAnother={vi.fn()}
      />
    );

    expect(screen.getByText(/Sem receita cadastrada em dezembro/)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Gasto de/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desfazer' })).not.toBeInTheDocument();
  });

  it('isWorse ignora o estado neutro e compara ok < warn < over', () => {
    const m = (status: MonthMargin['status']) => ({ ...before, status });
    expect(isWorse(m('ok'), m('warn'))).toBe(true);
    expect(isWorse(m('warn'), m('over'))).toBe(true);
    expect(isWorse(m('warn'), m('warn'))).toBe(false);
    expect(isWorse(m('over'), m('warn'))).toBe(false);
    expect(isWorse(m('neutral'), m('over'))).toBe(false);
  });
});
