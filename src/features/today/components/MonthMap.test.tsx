import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MonthMap } from './MonthMap';

const daily = [120, 98, 210, 130, 160, 85, 340, 140, 175, 60, 190, 212, 203, 61.4].concat(
  new Array(17).fill(0)
);

describe('MonthMap', () => {
  it('conta os dias acima da cota e descreve o gráfico em texto', () => {
    const { container } = render(<MonthMap daily={daily} plan={145.16} day={14} />);
    expect(screen.getByText('7 dias acima da cota')).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: /^Gasto por dia até hoje: 7 no plano, 6 perto e 1 acima do plano de R\$\s145,16\.$/,
      })
    ).toBeInTheDocument();
    expect(container.querySelectorAll('.map-bar')).toHaveLength(31);
    expect(container.querySelectorAll('.map-bar.ok')).toHaveLength(7);
    expect(container.querySelectorAll('.map-bar.near')).toHaveLength(6);
    expect(container.querySelectorAll('.map-bar.over')).toHaveLength(1);
    expect(container.querySelectorAll('.map-bar.future')).toHaveLength(17);
    expect(container.querySelector('.map-bar.today')).not.toBeNull();
  });

  it('no mês corrente mostra onde o mês fecha nesse ritmo', () => {
    render(<MonthMap daily={daily} plan={145.16} day={14} projection={-4494.65} />);
    expect(screen.getByText(/nesse ritmo fecha em −R\$\s4\.494,65/)).toBeInTheDocument();
  });

  it('sem nenhum dia acima: texto neutro', () => {
    render(<MonthMap daily={new Array(30).fill(10)} plan={100} day={30} />);
    expect(screen.getByText('Nenhum dia acima da cota')).toBeInTheDocument();
  });
});
