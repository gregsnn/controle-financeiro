import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { formatMoneyInput, parseMoneyInput } from '../../../shared/lib/format/moneyInput';

/**
 * Edição inline do valor da fatura: abre com foco e seleção, confirma ao sair do campo,
 * com Enter ou clicando fora; Escape descarta.
 */
export function useInlineBillEditor(value: string, onChange: (value: string) => void) {
  const [isEditing, setIsEditing] = useState(false);
  const [inputValue, setInputValue] = useState(value);
  const [hasValue, setHasValue] = useState(false);
  const inputShellRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hasCommittedRef = useRef(false);

  useEffect(() => {
    if (!isEditing) {
      setInputValue(value);
    }
    setHasValue(!!value && value !== 'R$ 0,00');
  }, [isEditing, value]);

  useLayoutEffect(() => {
    if (!isEditing) return;

    hasCommittedRef.current = false;
    inputRef.current?.focus();
    const frameId = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    const timeoutId = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
    };
  }, [isEditing]);

  const commit = useCallback(() => {
    if (hasCommittedRef.current) return;
    hasCommittedRef.current = true;
    setIsEditing(false);
    const parsed = parseMoneyInput(inputValue, { allowZero: true });
    if (parsed !== null && parsed > 0) {
      const formatted = formatMoneyInput(parsed);
      onChange(formatted);
      setInputValue(formatted);
      setHasValue(true);
    } else {
      onChange('');
      setInputValue('');
      setHasValue(false);
    }
  }, [inputValue, onChange]);

  useEffect(() => {
    if (!isEditing) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (inputShellRef.current?.contains(event.target as Node)) return;
      inputRef.current?.blur();
      commit();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [commit, isEditing]);

  const startEditing = () => {
    setIsEditing(true);
    window.setTimeout(() => {
      inputRef.current?.focus();
      const length = inputRef.current?.value.length || 0;
      inputRef.current?.setSelectionRange(length, length);
    }, 100);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') inputRef.current?.blur();
    if (e.key === 'Escape') {
      setInputValue(value);
      setIsEditing(false);
    }
  };

  return {
    isEditing,
    hasValue,
    inputValue,
    setInputValue,
    inputRef,
    inputShellRef,
    startEditing,
    commit,
    handleKeyDown,
  };
}
