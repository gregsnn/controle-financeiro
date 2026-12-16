import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OverflowMenu } from './OverflowMenu';

const renderMenu = () =>
  render(
    <OverflowMenu
      onExport={vi.fn()}
      onDownload={vi.fn()}
      onImportFile={vi.fn()}
      onReset={vi.fn()}
    />
  );

describe('OverflowMenu (padrão menu button)', () => {
  it('abre com foco no primeiro item e navega com setas, Home e End', () => {
    renderMenu();
    const button = screen.getByRole('button', { name: 'Mais opções' });
    fireEvent.click(button);
    const items = screen.getAllByRole('menuitem');
    expect(items[0]).toHaveFocus();
    expect(items.every((item) => item.tabIndex === -1)).toBe(true);

    fireEvent.keyDown(items[0], { key: 'ArrowDown' });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(items[1], { key: 'End' });
    expect(items[items.length - 1]).toHaveFocus();
    fireEvent.keyDown(items[items.length - 1], { key: 'ArrowDown' });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(items[0], { key: 'ArrowUp' });
    expect(items[items.length - 1]).toHaveFocus();
    fireEvent.keyDown(items[items.length - 1], { key: 'Home' });
    expect(items[0]).toHaveFocus();
  });

  it('Esc e Tab fecham o menu e devolvem o foco ao botão', () => {
    renderMenu();
    const button = screen.getByRole('button', { name: 'Mais opções' });
    fireEvent.click(button);
    fireEvent.keyDown(screen.getAllByRole('menuitem')[1], { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    fireEvent.keyDown(button, { key: 'ArrowDown' });
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.keyDown(screen.getAllByRole('menuitem')[2], { key: 'Tab' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('com conta logada, mostra "Sair da conta" com o e-mail', () => {
    const onLogout = vi.fn();
    render(
      <OverflowMenu
        onExport={vi.fn()}
        onDownload={vi.fn()}
        onImportFile={vi.fn()}
        onReset={vi.fn()}
        account={{ email: 'greg@exemplo.com', onLogout }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mais opções' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Sair da conta/ }));
    expect(onLogout).toHaveBeenCalled();
  });

  it('sem conta (dados só no navegador), não há "Sair da conta"', () => {
    renderMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Mais opções' }));
    expect(screen.queryByRole('menuitem', { name: /Sair da conta/ })).not.toBeInTheDocument();
  });
});
