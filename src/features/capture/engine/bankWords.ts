import type { CardBillItem } from '../../../shared/domain/types';
import { normalizeCaptureText } from './tokenizer';

/**
 * Apelidos de banco (já normalizados) pela palavra que aparece no nome do cartão
 * ("uber 15 nu" com o cartão "Nubank"; "uber 15 san" com o "Santander").
 */
export const BANK_NICKNAMES: Record<string, string[]> = {
  nubank: ['nu', 'roxinho', 'roxo'],
  santander: ['san'],
  itau: ['ita'],
  brasil: ['bb'],
  caixa: ['cef'],
  c6: ['c6 bank'],
  inter: ['banco inter'],
  bradesco: ['brades'],
};

/**
 * Bancos que, escritos na frase, querem dizer "paguei com o cartão desse banco". Só nomes
 * inteiros e sem outro sentido comum (fora "caixa", "safra"...). Serve para avisar quando
 * o cartão citado não está cadastrado (DADOS-10), em vez de gravar no Pix.
 */
export const KNOWN_BANKS: Record<string, string> = {
  nubank: 'Nubank',
  santander: 'Santander',
  itau: 'Itaú',
  bradesco: 'Bradesco',
  bb: 'Banco do Brasil',
  banrisul: 'Banrisul',
  sicredi: 'Sicredi',
  sicoob: 'Sicoob',
  inter: 'Inter',
  c6: 'C6',
  picpay: 'PicPay',
  neon: 'Neon',
  btg: 'BTG',
  ourocard: 'Ourocard',
  hipercard: 'Hipercard',
  will: 'Will Bank',
};

/** Todas as palavras de apelido (para não irem para a descrição nem esconderem o valor). */
export const ALL_BANK_NICKNAMES = Object.values(BANK_NICKNAMES)
  .flat()
  .filter((alias) => !alias.includes(' '));

const words = (value: string) =>
  normalizeCaptureText(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

/** Nome, id e apelidos do cartão, como termos de busca normalizados. */
export function cardTerms(card: CardBillItem): string[] {
  const nameWords = words(card.name || '');
  const aliases = Object.entries(BANK_NICKNAMES)
    .filter(([bank]) => nameWords.includes(bank) || words(card.id).includes(bank))
    .flatMap(([, list]) => list);
  return [card.name, card.id, ...aliases].filter(Boolean);
}

/** Palavras da frase que nomeiam os cartões cadastrados (nome, id e apelidos). */
export function cardWords(cards: readonly CardBillItem[]): Set<string> {
  return new Set(cards.flatMap((card) => cardTerms(card).flatMap(words)));
}

/**
 * Banco conhecido citado na frase que não casa com nenhum cartão cadastrado:
 * "mercado 230 nubank" num app sem o Nubank → "Nubank".
 */
export function findUnknownBank(input: string, cards: readonly CardBillItem[]): string | null {
  const known = cardWords(cards);
  const found = words(input).find((word) => KNOWN_BANKS[word] && !known.has(word));
  return found ? KNOWN_BANKS[found] : null;
}
