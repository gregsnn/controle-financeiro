import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toast } from './Toast';

describe('Toast', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const message = { id: 1, text: 'Gasto apagado', action: { label: 'Desfazer', onClick: vi.fn() } };

  it('fica na tela por 15 s com "Desfazer" e some depois', () => {
    const onDismiss = vi.fn();
    render(<Toast message={message} onDismiss={onDismiss} />);
    act(() => void vi.advanceTimersByTime(14_000));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1_500));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('pausa com o foco ou o ponteiro no aviso', () => {
    const onDismiss = vi.fn();
    render(<Toast message={message} onDismiss={onDismiss} />);
    const button = screen.getByRole('button', { name: 'Desfazer' });
    fireEvent.focus(button);
    act(() => void vi.advanceTimersByTime(60_000));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.blur(button);
    act(() => void vi.advanceTimersByTime(16_000));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
