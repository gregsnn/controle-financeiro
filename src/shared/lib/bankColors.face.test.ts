import { describe, expect, it } from 'vitest';
import { cardFace, detectBankColor, whiteContrast } from './bankColors';

const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

describe('detectBankColor', () => {
  it('ignora acentos', () => {
    expect(detectBankColor('Itaú Personnalité')).toBe('#EC7000');
  });
  it('só aceita o banco como palavra inteira', () => {
    expect(detectBankColor('Internacional')).toBeUndefined();
    expect(detectBankColor('Ourocard')).toBeUndefined();
    expect(detectBankColor('Banco Inter')).toBe('#FF7A00');
    expect(detectBankColor('Nubank')).toBe('#820AD1');
  });
});

describe('cardFace', () => {
  it.each(['#FF7A00', '#EC0000', '#FEDD00', '#820AD1', '#00A859'])(
    'texto branco passa de 4,5:1 sobre %s',
    (color) => {
      expect(whiteContrast(rgb(cardFace(color).face))).toBeGreaterThanOrEqual(4.5);
    }
  );
  it('cores claras ganham a faixa com a cor original', () => {
    expect(cardFace('#FF7A00').accent).toBe('#FF7A00');
    expect(cardFace('#820AD1').accent).toBeNull();
  });
  it('Itaú usa o azul da marca com a faixa laranja', () => {
    expect(cardFace('#EC7000', 'Itaú Personnalité')).toEqual({
      face: '#12306B',
      accent: '#EC7000',
    });
  });
});
