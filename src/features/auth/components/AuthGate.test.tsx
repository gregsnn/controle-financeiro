import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthGate } from './AuthGate';
import { useSession } from './SessionContext';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function Child() {
  const session = useSession();
  return <p>Logado como {session?.user.email}</p>;
}

describe('AuthGate', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sem sessão, mostra a tela de entrar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(401, { error: { code: 'unauthorized', message: 'Entre.' } }))
    );
    render(<AuthGate>{() => <Child />}</AuthGate>);
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(screen.queryByText(/sessão terminou/)).not.toBeInTheDocument();
  });

  it('com sessão, entrega o store da conta para o app', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, { user: { id: 'u1', email: 'greg@exemplo.com' } }))
    );
    const children = vi.fn(() => <Child />);
    render(<AuthGate>{children}</AuthGate>);
    expect(await screen.findByText('Logado como greg@exemplo.com')).toBeInTheDocument();
    expect(children).toHaveBeenCalledWith(expect.objectContaining({ actions: expect.anything() }));
  });

  it('sem conexão, oferece tentar de novo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );
    render(<AuthGate>{() => <Child />}</AuthGate>);
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('servidor'));
  });
});
