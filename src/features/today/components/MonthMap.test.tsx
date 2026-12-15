import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MonthMap } from './MonthMap';

const daily = [120, 98, 210, 130, 160, 85, 340, 140, 175, 60, 190, 212, 203, 61.4].concat(
  new Array(17).fill(0)
);

describe('MonthMap', () => {
  it('conta os dias acima do plano e descreve o gráfico em texto', () => {
    const { container } = render(<MonthMap daily={daily} plan={145.16} day={14} />);
    expect(screen.getByText('7 dias acima do plano')).toBeInTheDocument();
    expect(
      screen.getByRole('slider', {
        name: 'Mapa do mês',
        description:
          /^Gasto por dia até hoje: 4 dentro, 3 quase no limite e 7 acima do plano do dia de R\$\s145,16\.$/,
      })
    ).toBeInTheDocument();
    expect(container.querySelectorAll('.map-bar')).toHaveLength(31);
    expect(container.querySelectorAll('.map-bar.ok')).toHaveLength(4);
    expect(container.querySelectorAll('.map-bar.near')).toHaveLength(3);
    expect(container.querySelectorAll('.map-bar.over')).toHaveLength(7);
    expect(container.querySelectorAll('.map-bar.future')).toHaveLength(17);
    expect(container.querySelector('.map-bar.today')).not.toBeNull();
  });

  it('no mês corrente mostra quanto sobra ou falta no fim do mês se continuar assim', () => {
    const { rerender } = render(
      <MonthMap
        daily={daily}
        plan={145.16}
        day={14}
        projection={{ amount: -4494.65, oneOff: false }}
      />
    );
    expect(
      screen.getByText(/Se continuar assim, faltam R\$\s4\.494,65 no fim do mês/)
    ).toBeInTheDocument();
    rerender(
      <MonthMap daily={daily} plan={145.16} day={14} projection={{ amount: 320, oneOff: false }} />
    );
    expect(
      screen.getByText(/Se continuar assim, sobram R\$\s320,00 no fim do mês/)
    ).toBeInTheDocument();
  });

  it('sem nenhum dia acima: texto neutro', () => {
    render(<MonthMap daily={new Array(30).fill(10)} plan={100} day={30} />);
    expect(screen.getByText('Nenhum dia acima do plano')).toBeInTheDocument();
  });
});
