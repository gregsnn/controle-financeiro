import { useState } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { applyMoneyMaskPreservingCaret } from './moneyInput';

function MoneyField() {
  const [value, setValue] = useState('');
  return (
    <input
      aria-label="Valor"
      value={value}
      onChange={(e) => setValue(applyMoneyMaskPreservingCaret(e.target))}
    />
  );
}

let frames: FrameRequestCallback[] = [];

beforeEach(() => {
  frames = [];
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    frames.push(cb);
    return frames.length;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function flushFrames() {
  act(() => {
    const pending = frames;
    frames = [];
    pending.forEach((cb) => cb(0));
  });
}

const nativeValueSetter = Object.getOwnPropertyDescriptor(
  HTMLInputElement.prototype,
  'value'
)!.set!;

/** Edita como o navegador: troca o valor, põe o cursor e dispara `input`. */
function edit(input: HTMLInputElement, next: string, caret: number) {
  act(() => {
    nativeValueSetter.call(input, next);
    input.setSelectionRange(caret, caret);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  flushFrames();
}

/** Digita como o navegador: insere no cursor, dispara change, deixa o frame rodar. */
function typeAtCaret(input: HTMLInputElement, text: string) {
  for (const char of text) {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    edit(input, input.value.slice(0, start) + char + input.value.slice(end), start + 1);
  }
}

function backspace(input: HTMLInputElement) {
  const start = input.selectionStart ?? input.value.length;
  edit(input, input.value.slice(0, start - 1) + input.value.slice(start), start - 1);
}

describe('campo de valor: cursor ao digitar', () => {
  it('digitar 370000 num campo vazio vira 3.700,00', () => {
    render(<MoneyField />);
    const input = screen.getByLabelText('Valor') as HTMLInputElement;
    input.focus();

    typeAtCaret(input, '370000');

    expect(input.value).toBe('3.700,00');
    expect(input.selectionStart).toBe(input.value.length);
  });

  it('cada dígito entra pela direita, com o cursor no fim', () => {
    render(<MoneyField />);
    const input = screen.getByLabelText('Valor') as HTMLInputElement;
    input.focus();

    const seen: string[] = [];
    for (const digit of '3700') {
      typeAtCaret(input, digit);
      seen.push(input.value);
      expect(input.selectionStart).toBe(input.value.length);
    }
    expect(seen).toEqual(['0,03', '0,37', '3,70', '37,00']);
  });

  it('editar no meio mantém o cursor junto do dígito editado', () => {
    render(<MoneyField />);
    const input = screen.getByLabelText('Valor') as HTMLInputElement;
    input.focus();
    typeAtCaret(input, '320000');
    expect(input.value).toBe('3.200,00');

    // cursor logo depois do "2": 3.2|00,00
    input.setSelectionRange(3, 3);
    typeAtCaret(input, '5');
    expect(input.value).toBe('32.500,00');
    expect(input.value.slice(0, input.selectionStart ?? 0)).toBe('32.5');

    backspace(input);
    expect(input.value).toBe('3.200,00');
    expect(input.value.slice(0, input.selectionStart ?? 0)).toBe('3.2');
  });

  it('apagar com backspace no fim tira o último dígito', () => {
    render(<MoneyField />);
    const input = screen.getByLabelText('Valor') as HTMLInputElement;
    input.focus();
    typeAtCaret(input, '370000');
    backspace(input);
    expect(input.value).toBe('370,00');
    expect(input.selectionStart).toBe(input.value.length);
  });
});
