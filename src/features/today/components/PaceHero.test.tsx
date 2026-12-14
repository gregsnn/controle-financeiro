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
  S: 3310,
  D: 31,
  d: 14,
  dr: 18,
  Q: 183.89,
  E: 2481.25,
  r: 0.88,
  perDayPlan: 177.23,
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
  it('no ritmo: chip com ícone e texto, sobra, R$ por dia e régua com leitura', () => {
    const { container } = renderHero({});
    expect(screen.getByText('No ritmo').querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Sobra até o fim do mês')).toBeInTheDocument();
    expect(screen.getByText('R$ 3.310,00', { selector: '.amount .sr-only' })).toBeInTheDocument();
    expect(screen.getByText(/Você pode gastar/)).toHaveTextContent(
      'Você pode gastar R$ 183,89 por dia até o dia 31.'
    );
    expect(container.querySelector('.hero.ok')).not.toBeNull();
    expect(screen.getByRole('img', { name: /Gasto de R\$\s2\.184,20/ })).toBeInTheDocument();
    expect(screen.getByText(/O esperado até hoje era/)).toHaveTextContent(
      'Gastou R$ 2.184,20. O esperado até hoje era R$ 2.481,25: R$ 297,05 abaixo.'
    );
  });

  it('apertando: mostra o plano original por dia', () => {
    const { container } = renderHero({
      status: 'warn',
      V: 3974.2,
      Vtoday: 3974.2,
      S: 1520,
      Q: 126.67,
      E: 3544.65,
      d: 20,
      dr: 12,
    });
    expect(screen.getByText('Apertando').querySelector('svg')).not.toBeNull();
    expect(screen.getByText('O plano era R$ 177,23 por dia.')).toBeInTheDocument();
    expect(screen.getByText(/acima/)).toBeInTheDocument();
    expect(container.querySelector('.hero.warn')).not.toBeNull();
  });

  it('estourou: quanto passou e a ação "gaste só com o essencial"', () => {
    const { container } = renderHero({
      status: 'over',
      V: 5806.7,
      Vtoday: 5806.7,
      S: -312.5,
      Q: 0,
      E: 4785.27,
      d: 27,
      dr: 5,
    });
    expect(screen.getByText('Estourou').querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Passou do que podia')).toBeInTheDocument();
    expect(screen.getByText(/Você passou/)).toHaveTextContent(
      'Você passou R$ 312,50 do que podia. Gaste só com o essencial.'
    );
    expect(screen.getByText('Faltam 4 dias para o mês virar.')).toBeInTheDocument();
    expect(screen.getByText(/O Livre do mês era/)).toBeInTheDocument();
    expect(container.querySelector('.hero.over')).not.toBeNull();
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

  it('estourou pelo ritmo com sobra: mantém o R$/dia e avisa quanto passou do esperado', () => {
    renderHero({ status: 'over', V: 3200, Vtoday: 3200, E: 2481.25, S: 2294.2, Q: 127.46 });
    expect(screen.getByText('Estourou')).toBeInTheDocument();
    expect(screen.getByText('Sobra até o fim do mês')).toBeInTheDocument();
    expect(
      screen.getByText('Você está R$ 718,75 acima do esperado para hoje. Gaste só com o essencial.')
    ).toBeInTheDocument();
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
    expect(container.querySelector('p.amount')).toHaveTextContent('R$ 3.310,00');
  });
});
