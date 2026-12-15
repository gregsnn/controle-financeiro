import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import { PaceHero } from './PaceHero';

const base: MonthMargin = {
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
  Vday: 61.4,
  cota: 187.3,
  leftToday: 125.9,
  leftTodayReceived: null,
};

const renderHero = (margin: Partial<MonthMargin>, handlers = {}) =>
  render(
    <PaceHero
      margin={{ ...base, ...margin }}
      monthKey="2026-12"
      onAddRevenue={vi.fn()}
      onOpenCommitments={vi.fn()}
      {...handlers}
    />
  );

describe('PaceHero', () => {
  it('no ritmo: chip, pode gastar hoje, o valor do dia e o por dia que subiu', () => {
    const { container } = renderHero({});
    expect(screen.getByText('No ritmo').querySelector('svg')).not.toBeNull();
    expect(screen.getByText('R$ 297,05 a menos que o previsto até hoje')).toBeInTheDocument();
    expect(screen.getByText('Pode gastar hoje')).toBeInTheDocument();
    expect(screen.getByText('R$ 125,90', { selector: '.amount .sr-only' })).toBeInTheDocument();
    expect(container.querySelector('.say')).toHaveTextContent(
      'Hoje você pode gastar R$ 187,30 e já gastou R$ 61,40.'
    );
    expect(container.querySelector('.hero-foot')).toHaveTextContent(
      'Como você gastou menos, pode gastar R$ 194,71 por dia a partir de amanhã (o plano do dia era R$ 177,23).'
    );
    expect(container.querySelector('.hero.cota.ok')).not.toBeNull();
  });

  it('apertando: quanto passou do previsto e o por dia que caiu', () => {
    const { container } = renderHero({
      status: 'warn',
      V: 3974.2,
      Vtoday: 3974.2,
      S: 1520,
      E: 3544.65,
      diff: 429.55,
      daysUsed: 20,
      Q: 138.18,
      d: 20,
      dr: 12,
      Vday: 0,
      cota: 126.67,
      leftToday: 126.67,
    });
    expect(screen.getByText('Apertando').querySelector('svg')).not.toBeNull();
    expect(screen.getByText('R$ 429,55 a mais que o previsto até hoje')).toBeInTheDocument();
    expect(container.querySelector('.hero-foot')).toHaveTextContent(
      'A partir de amanhã, você pode gastar R$ 138,18 por dia (o plano do dia era R$ 177,23). Se passar de novo, esse valor cai.'
    );
    expect(container.querySelector('.hero.warn')).not.toBeNull();
  });

  it('DADOS-28: hoje passou do que podia: cor, selo e número negativo mudam juntos', () => {
    const { container } = renderHero({ Vday: 250, cota: 187.3, leftToday: -62.7, Q: 190.98 });
    expect(screen.getByText('Hoje você passou do que podia gastar')).toBeInTheDocument();
    expect(screen.getByText('Passou hoje')).toBeInTheDocument();
    expect(screen.queryByText('No ritmo')).toBeNull();
    expect(container.querySelector('.hero.cota.warn')).not.toBeNull();
    expect(container.querySelector('.amount.over')).toHaveTextContent('−R$62,70');
    expect(container.querySelector('.say')).toHaveTextContent(
      'Hoje você podia gastar R$ 187,30 e já gastou R$ 250,00.'
    );
    expect(container.querySelector('.hero-foot')).toHaveTextContent(
      'A partir de amanhã, você pode gastar R$ 190,98 por dia até o dia 31.'
    );
    expect(container.querySelector('.hero-foot')).not.toHaveTextContent('gastou menos');
  });

  it('DADOS-24: estourou: quanto falta no mês, sem "corte por dia"', () => {
    const { container } = renderHero({
      status: 'over',
      V: 5806.7,
      Vtoday: 5806.7,
      S: -312.5,
      Q: 0,
      E: 4785.27,
      d: 27,
      dr: 5,
      cota: 0,
      leftToday: -61.4,
    });
    expect(screen.getByText('Estourou').querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Falta no mês')).toBeInTheDocument();
    expect(container.querySelector('.say')).toHaveTextContent(
      'Você gastou R$ 5.806,70 de R$ 5.494,20 do livre do mês.'
    );
    expect(screen.getByText('4 dias pela frente')).toBeInTheDocument();
    expect(container.querySelector('.amount')).toHaveTextContent('R$ 312,50');
    expect(container.querySelector('.hero-foot')).toHaveTextContent(
      'Faltam R$ 312,50 para fechar o mês no zero. Até o dia 31, só o essencial; se der, reveja contas fixas e receitas.'
    );
    expect(container.querySelector('.hero-foot')).not.toHaveTextContent('corte');
    expect(container.querySelector('.hero.over')).not.toBeNull();
  });

  it('estourou pela fatura informada: explica a diferença do cartão', () => {
    const { container } = renderHero(
      { status: 'over', S: -2601.79, G: 3510.05, d: 14, dr: 18, cota: 0, leftToday: 0 },
      {
        gaps: [
          {
            cardId: 'card_san',
            name: 'Santander',
            informed: 4512.4,
            launched: 1002.35,
            gap: 3510.05,
          },
        ],
      }
    );
    expect(container.querySelector('.say')).toHaveTextContent(
      'A fatura do Santander veio R$ 3.510,05 acima do que está lançado aqui.'
    );
    expect(screen.getByText('17 dias pela frente')).toBeInTheDocument();
  });

  it('sem receita: neutro, sem régua, com a ação de adicionar receita', () => {
    const onAddRevenue = vi.fn();
    const { container } = renderHero(
      { status: 'neutral', reason: 'noRevenue', R: 0, L: -3205.8, S: -5390, Q: null, r: null },
      { onAddRevenue }
    );
    expect(screen.getByText('Sem receita').querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Falta saber quanto entra em dezembro')).toBeInTheDocument();
    expect(container.querySelector('.regua')).toBeNull();
    expect(container.querySelector('.hero.ok, .hero.warn, .hero.over')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar receita' }));
    expect(onAddRevenue).toHaveBeenCalled();
  });

  it('DADOS-34: contas fixas acima das receitas: o número grande é o mesmo "Falta no mês" do menu', () => {
    const { container } = renderHero({
      status: 'over',
      reason: 'negativeBase',
      L: -500,
      S: -800,
      r: null,
      Q: null,
    });
    expect(screen.getByText('Falta no mês')).toBeInTheDocument();
    expect(container.querySelector('.amount')).toHaveTextContent('R$800,00');
    expect(container.querySelector('.say')).toHaveTextContent(
      'Contas fixas e parcelas são maiores que as receitas em R$ 500,00. Com os gastos, faltam R$ 800,00.'
    );
    expect(container.querySelector('.regua')).toBeNull();
  });

  it('mês passado: fechamento pelo sinal, sem agulha', () => {
    const { container } = renderHero({ tense: 'past', status: 'over', S: -120, d: 31, dr: 0 });
    expect(screen.getByText('Faltou').querySelector('svg')).not.toBeNull();
    expect(container.querySelector('.say')).toHaveTextContent('Faltou R$ 120,00 em dezembro.');
    expect(container.querySelector('.regua-needle')).toBeNull();
  });

  it('mês futuro: previsão neutra com o por dia', () => {
    renderHero({ tense: 'future', status: 'neutral', Q: 177.23, d: 0, dr: 31, r: null });
    expect(screen.getByText('Previsão')).toBeInTheDocument();
    expect(screen.getByText('Sobra prevista para dezembro')).toBeInTheDocument();
    expect(screen.getByText(/se nada mudar/)).toHaveTextContent('Dá para gastar R$ 177,23 por dia');
  });

  it('receita ainda não recebida aparece como "a receber"', () => {
    renderHero({ toReceive: 1200 });
    expect(screen.getByText('R$ 1.200,00 ainda a receber.')).toBeInTheDocument();
  });

  it('o valor herói não usa aria-label em <p> (4.1.2)', () => {
    const { container } = renderHero({});
    expect(container.querySelector('p.amount')).not.toHaveAttribute('aria-label');
    expect(container.querySelector('p.amount')).toHaveTextContent('R$ 125,90');
  });
});
