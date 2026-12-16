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
  it('digitar 7500 num campo vazio fica 7500, com o cursor no fim', () => {
    render(<MoneyField />);
    const input = screen.getByLabelText('Valor') as HTMLInputElement;
    input.focus();

    typeAtCaret(input, '7500');

    expect(input.value).toBe('7500');
    expect(input.selectionStart).toBe(input.value.length);
  });

  it('letra digitada no meio some e o cursor fica no lugar', () => {
    render(<MoneyField />);
    const input = screen.getByLabelText('Valor') as HTMLInputElement;
    input.focus();
    typeAtCaret(input, '3200');
    input.setSelectionRange(2, 2);
    typeAtCaret(input, 'x');
    expect(input.value).toBe('3200');
    expect(input.selectionStart).toBe(2);
  });

  it('editar no meio e apagar com backspace não mexem no resto', () => {
    render(<MoneyField />);
    const input = screen.getByLabelText('Valor') as HTMLInputElement;
    input.focus();
    typeAtCaret(input, '10,5');
    input.setSelectionRange(2, 2);
    typeAtCaret(input, '0');
    expect(input.value).toBe('100,5');
    backspace(input);
    expect(input.value).toBe('10,5');
  });
});
