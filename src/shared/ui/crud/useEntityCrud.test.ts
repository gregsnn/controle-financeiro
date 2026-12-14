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
      validate: (form) => form.name.trim() !== '',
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
