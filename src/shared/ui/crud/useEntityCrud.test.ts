import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useEntityCrud } from './useEntityCrud';

type Item = { id: string; name: string };
type Form = { name: string };

function setup() {
  const actions = { add: vi.fn(), update: vi.fn(), remove: vi.fn() };
  const onSaved = vi.fn();
  const hook = renderHook(() =>
    useEntityCrud<Item, Form, { name: string }>({
      actions,
      emptyForm: () => ({ name: '' }),
      toForm: (item) => ({ name: item.name }),
      fromForm: (form) => ({ name: form.name.trim() }),
      validate: (form) => (form.name.trim() !== '' ? null : 'Escreva um nome.'),
      onSaved,
    })
  );
  return { ...hook, actions, onSaved };
}

describe('useEntityCrud', () => {
  it('não envia formulário inválido e mantém o modal aberto', async () => {
    const { result, actions } = setup();
    act(() => result.current.openCreate());
    await act(() => result.current.submit());
    expect(actions.add).not.toHaveBeenCalled();
    expect(result.current.isOpen).toBe(true);
    expect(result.current.error).toBe('Escreva um nome.');
    act(() => result.current.setForm({ name: 'M' }));
    expect(result.current.error).toBeNull();
  });

  it('avisa quando fromForm recusa o formulário', async () => {
    const actions = { add: vi.fn(), update: vi.fn(), remove: vi.fn() };
    const { result } = renderHook(() =>
      useEntityCrud<Item, Form, { name: string }>({
        actions,
        emptyForm: () => ({ name: 'x' }),
        toForm: (item) => ({ name: item.name }),
        fromForm: () => null,
        invalidMessage: 'Informe um valor maior que zero.',
      })
    );
    act(() => result.current.openCreate());
    await act(() => result.current.submit());
    expect(actions.add).not.toHaveBeenCalled();
    expect(result.current.error).toBe('Informe um valor maior que zero.');
  });

  it('ignora um segundo envio enquanto o primeiro grava', async () => {
    let resolveAdd: () => void = () => {};
    const actions = {
      add: vi.fn(() => new Promise<void>((resolve) => (resolveAdd = resolve))),
      update: vi.fn(),
      remove: vi.fn(),
    };
    const { result } = renderHook(() =>
      useEntityCrud<Item, Form, { name: string }>({
        actions,
        emptyForm: () => ({ name: 'Luz' }),
        toForm: (item) => ({ name: item.name }),
        fromForm: (form) => ({ name: form.name }),
      })
    );
    act(() => result.current.openCreate());
    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.submit();
    });
    await act(() => result.current.submit());
    resolveAdd();
    await act(() => first);
    expect(actions.add).toHaveBeenCalledTimes(1);
  });

  it('cria, edita e fecha o modal; onSaved recebe payload e modo', async () => {
    const { result, actions, onSaved } = setup();
    act(() => result.current.openCreate());
    act(() => result.current.setForm({ name: ' Mercado ' }));
    await act(() => result.current.submit());
    expect(actions.add).toHaveBeenCalledWith({ name: 'Mercado' });
    expect(onSaved).toHaveBeenCalledWith({ name: 'Mercado' }, 'create');
    expect(result.current.isOpen).toBe(false);

    act(() => result.current.openEdit({ id: 'x1', name: 'Luz' }));
    expect(result.current.mode).toBe('edit');
    expect(result.current.form).toEqual({ name: 'Luz' });
    await act(() => result.current.submit());
    expect(actions.update).toHaveBeenCalledWith('x1', { name: 'Luz' });
  });

  it('exclusão passa pela confirmação', async () => {
    const { result, actions } = setup();
    act(() => result.current.openDelete({ id: 'x1', name: 'Luz' }));
    expect(result.current.deleteTarget).toEqual({ id: 'x1', name: 'Luz' });
    act(() => result.current.cancelDelete());
    expect(actions.remove).not.toHaveBeenCalled();

    act(() => result.current.openDelete({ id: 'x1', name: 'Luz' }));
    await act(() => result.current.confirmDelete());
    expect(actions.remove).toHaveBeenCalledWith('x1');
    expect(result.current.deleteTarget).toBeNull();
  });
});
