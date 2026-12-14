import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestStore } from '../../test/renderWithStore';
import { StoreProvider } from './StoreProvider';

describe('StoreProvider', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ao voltar para a aba (visibilitychange) recalcula hoje depois da meia-noite', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 14, 23, 50));
    const { store } = await createTestStore();
    render(
      <StoreProvider store={store}>
        <span />
      </StoreProvider>
    );
    expect(store.getState().today).toBe('2026-12-14');

    vi.setSystemTime(new Date(2026, 11, 15, 0, 5));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(store.getState().today).toBe('2026-12-15');
  });
});
