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
  Q: 183.89,
  E: 2481.25,
  r: 0.88,
  perDayPlan: 177.23,
  Vday: 61.4,
  cota: 187.3,
  leftToday: 125.9,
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
  it('no ritmo: chip, quanto ainda cabe hoje, cota do dia e cota que subiu', () => {
    const { container } = renderHero({});
    expect(screen.getByText('No ritmo').querySelector('svg')).not.toBeNull();
    expect(screen.getByText('R$ 297,05 abaixo do esperado')).toBeInTheDocument();
    expect(screen.getByText('Ainda pode gastar hoje')).toBeInTheDocument();
    expect(screen.getByText('R$ 125,90', { selector: '.amount .sr-only' })).toBeInTheDocument();
    expect(container.querySelector('.say')).toHaveTextContent(
      'Cota de hoje R$ 187,30 · você já gastou R$ 61,40.'
    );
    expect(container.querySelector('.hero-foot')).toHaveTextContent(
      'Sua cota subiu de R$ 177,23 para R$ 187,30 por dia porque você gastou menos.'
    );
    expect(container.querySelector('.hero.cota.ok')).not.toBeNull();
  });

  it('apertando: quanto passou do esperado e a cota que caiu', () => {
    const { container } = renderHero({
      status: 'warn',
      V: 3974.2,
      Vtoday: 3974.2,
      S: 1520,
      E: 3544.65,
      d: 20,
      dr: 12,
      Vday: 0,
      cota: 126.67,
      leftToday: 126.67,
    });
    expect(screen.getByText('Apertando').querySelector('svg')).not.toBeNull();
    expect(screen.getByText('R$ 429,55 acima do esperado')).toBeInTheDocument();
    expect(container.querySelector('.hero-foot')).toHaveTextContent(
      'Sua cota caiu de R$ 177,23 para R$ 126,67 por dia. Mais um dia acima e ela cai de novo.'
    );
    expect(container.querySelector('.hero.warn')).not.toBeNull();
  });

  it('hoje passou da cota: mostra quanto passou, sem sinal escondido no número', () => {
    renderHero({ Vday: 250, cota: 187.3, leftToday: -62.7 });
    expect(screen.getByText('Hoje passou da cota')).toBeInTheDocument();
    expect(screen.getByText('R$ 62,70', { selector: '.amount .sr-only' })).toBeInTheDocument();
  });

  it('estourou: quanto passou do livre e a ação "só o essencial"', () => {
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
    expect(screen.getByText('Passou do que era livre')).toBeInTheDocument();
    expect(container.querySelector('.say')).toHaveTextContent(
      'Você gastou R$ 5.806,70 de R$ 5.494,20 livres.'
    );
    expect(screen.getByText('4 dias pela frente')).toBeInTheDocument();
    expect(container.querySelector('.amount')).toHaveTextContent('R$ 312,50');
    expect(container.querySelector('.hero-foot')).toHaveTextContent(
      'Para fechar no zero, corte R$ 78,13 por dia do que vier até 31/12.'
    );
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

  it('fixas e parcelas acima das receitas: vermelho sem ritmo', () => {
    const { container } = renderHero({
      status: 'over',
      reason: 'negativeBase',
      L: -500,
      S: -800,
      r: null,
      Q: null,
    });
    expect(screen.getByText(/superam suas receitas/)).toHaveTextContent(
      'Fixas e parcelas superam suas receitas em R$ 500,00.'
    );
    expect(container.querySelector('.regua')).toBeNull();
  });

  it('mês passado: fechamento pelo sinal, sem agulha', () => {
    const { container } = renderHero({ tense: 'past', status: 'over', S: -120, d: 31, dr: 0 });
    expect(screen.getByText('Faltou').querySelector('svg')).not.toBeNull();
    expect(container.querySelector('.say')).toHaveTextContent('Faltou R$ 120,00 em dezembro.');
    expect(container.querySelector('.regua-needle')).toBeNull();
  });

  it('mês futuro: previsão neutra com o Livre por dia', () => {
    renderHero({ tense: 'future', status: 'neutral', Q: 177.23, d: 0, dr: 31, r: null });
    expect(screen.getByText('Previsão')).toBeInTheDocument();
    expect(screen.getByText('Sobra prevista para dezembro')).toBeInTheDocument();
    expect(screen.getByText(/se nada mudar/)).toHaveTextContent('Dá R$ 177,23 por dia');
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
