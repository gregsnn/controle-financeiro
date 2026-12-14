const CARD_DISPLAY_NAMES = {
  santander: 'Santander',
  nubank: 'Nubank',
  itau: 'Itaú',
  bradesco: 'Bradesco',
  caixa: 'CAIXA',
  bb: 'Banco do Brasil',
  banrisul: 'Banrisul',
  sicredi: 'Sicredi',
  inter: 'Inter',
  c6: 'C6 Bank',
  votorantim: 'BV',
  safra: 'Safra',
  hsbc: 'HSBC',
} as const;

type CardBrand = keyof typeof CARD_DISPLAY_NAMES;

/** Apelidos já normalizados (minúsculas, sem acento) → banco. */
const CARD_NAME_ALIASES: Readonly<Record<string, CardBrand>> = {
  nubank: 'nubank',
  'nubank credito': 'nubank',
  'nu cartao': 'nubank',
  santander: 'santander',
  'banco santander': 'santander',
  bradesco: 'bradesco',
  'banco bradesco': 'bradesco',
  itau: 'itau',
  'itau unibanco': 'itau',
  'banco itau': 'itau',
  caixa: 'caixa',
  'caixa economica': 'caixa',
  'banco do brasil': 'bb',
  'bb cartao': 'bb',
  banrisul: 'banrisul',
  'banco banrisul': 'banrisul',
  sicredi: 'sicredi',
  'banco sicredi': 'sicredi',
  inter: 'inter',
  'banco inter': 'inter',
  c6: 'c6',
  'c6 bank': 'c6',
  votorantim: 'votorantim',
  bv: 'votorantim',
  'banco votorantim': 'votorantim',
  'banco bv': 'votorantim',
  safra: 'safra',
  'banco safra': 'safra',
  hsbc: 'hsbc',
  'banco hsbc': 'hsbc',
};

function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

/** Nome de exibição canônico de um cartão conhecido ("nu cartão" → "Nubank"); senão devolve o nome original. */
export function normalizeCardName(name: string): string {
  const brand = CARD_NAME_ALIASES[normalizeText(name || '')];
  return brand ? CARD_DISPLAY_NAMES[brand] : name;
}
