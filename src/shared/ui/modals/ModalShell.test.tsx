import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ModalShell } from './ModalShell';

function Harness({ status = '' }: { status?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <main>
        <button type="button" onClick={() => setOpen(true)}>
          Abrir
        </button>
      </main>
      <ModalShell open={open} title="Diálogo" onClose={() => setOpen(false)} status={status}>
        <input aria-label="Primeiro" />
        <button type="button">Último</button>
      </ModalShell>
    </>
  );
}

describe('ModalShell (acessibilidade)', () => {
  it('prende o Tab no diálogo, deixa o resto inerte e devolve o foco ao gatilho', () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Abrir' });
    opener.focus();
    fireEvent.click(opener);

    expect(screen.getByLabelText('Primeiro')).toHaveFocus();
    expect(opener.closest('main')).toHaveAttribute('inert');

    // No último, Tab volta ao primeiro; no primeiro, Shift+Tab vai ao último.
    screen.getByRole('button', { name: 'Último' }).focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(screen.getByLabelText('Primeiro')).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(screen.getByRole('button', { name: 'Último' })).toHaveFocus();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(opener.closest('main')).not.toHaveAttribute('inert');
    expect(opener).toHaveFocus();
  });

  it('mantém uma região de status persistente dentro do diálogo', () => {
    const { rerender } = render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    const region = screen.getByRole('status');
    expect(region).toBeEmptyDOMElement();
    rerender(<Harness status="Salvo" />);
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent('Salvo');
  });
});
