import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithStore } from '../../test/renderWithStore';
import { SaveErrorBanner } from './Shell';

describe('SaveErrorBanner', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('avisa quando a gravação falha e some quando volta a gravar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { store, repo } = await renderWithStore(<SaveErrorBanner />);
    vi.spyOn(repo.variableExpenses, 'putMany').mockRejectedValueOnce(new Error('quota'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await act(async () => {
      store.actions.add('variableExpenses', { name: 'Café', amount: 8 });
      await store.actions.flush();
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não conseguimos salvar suas últimas alterações'
    );

    await act(() => store.actions.flush());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
