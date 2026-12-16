import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../../../shared/persistence/rest/apiClient';
import { LoginScreen } from './LoginScreen';

const user = { id: 'u1', email: 'greg@exemplo.com' };

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: password } });
}

describe('LoginScreen', () => {
  it('entra com e-mail limpo (sem espaços, minúsculo) e devolve a conta', async () => {
    const submit = vi.fn().mockResolvedValue(user);
    const onEnter = vi.fn();
    render(<LoginScreen onEnter={onEnter} submit={submit} />);
    fill('  Greg@Exemplo.com ', 'qualquer');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(onEnter).toHaveBeenCalledWith(user));
    expect(submit).toHaveBeenCalledWith('login', {
      email: 'greg@exemplo.com',
      password: 'qualquer',
    });
  });

  it('valida antes de chamar o servidor', () => {
    const submit = vi.fn();
    render(<LoginScreen onEnter={vi.fn()} submit={submit} />);
    fill('greg', 'x');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Digite um e-mail válido');
    expect(submit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(screen.getByRole('heading', { name: 'Criar conta' })).toBeInTheDocument();
    fill('greg@exemplo.com', 'curta');
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(screen.getByRole('alert')).toHaveTextContent('pelo menos 10 caracteres');
    expect(submit).not.toHaveBeenCalled();
  });

  it('mostra a mensagem do servidor; sem rede ou erro 5xx, um texto genérico', async () => {
    const submit = vi
      .fn()
      .mockRejectedValueOnce(
        new ApiRequestError(401, 'unauthorized', 'E-mail ou senha incorretos.')
      )
      .mockRejectedValueOnce(new ApiRequestError(0, 'network', 'x'))
      .mockRejectedValueOnce(new ApiRequestError(500, 'internal', 'stack trace'));
    render(<LoginScreen onEnter={vi.fn()} submit={submit} />);
    fill('greg@exemplo.com', 'senha errada');
    const button = screen.getByRole('button', { name: 'Entrar' });

    fireEvent.click(button);
    await screen.findByText('E-mail ou senha incorretos.');
    fireEvent.click(button);
    await screen.findByText(/Sem conexão com o servidor/);
    fireEvent.click(button);
    await screen.findByText(/Não deu certo agora/);
    expect(screen.queryByText('stack trace')).not.toBeInTheDocument();
  });

  it('mostrar e esconder a senha', () => {
    render(<LoginScreen onEnter={vi.fn()} submit={vi.fn()} />);
    const input = screen.getByLabelText('Senha');
    expect(input).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(input).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Esconder senha' }));
    expect(input).toHaveAttribute('type', 'password');
  });
});
