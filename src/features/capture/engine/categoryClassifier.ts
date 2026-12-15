import { normalizeCaptureText } from './tokenizer';

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  mercado: ['mercado', 'supermercado', 'feira', 'hortifruti', 'acougue'],
  casa: ['mercado', 'casa', 'supermercado'],
  telefone: ['telefone', 'internet', 'fibra', 'celular'],
  aluguel: ['aluguel', 'condominio'],
  streaming: ['netflix', 'spotify', 'streaming', 'prime', 'disney'],
  seguro: ['seguro', 'plano'],
  investimento: ['investimento', 'dividendo', 'renda'],
  pet: ['pet', 'racao', 'veterinario', 'vet', 'tosa', 'petshop'],
  saude: [
    'farmacia',
    'remedio',
    'dentista',
    'hospital',
    'medico',
    'terapia',
    'consulta',
    'exame',
    'oculos',
  ],
  transporte: [
    'uber',
    '99pop',
    'taxi',
    'gasolina',
    'combustivel',
    'estacionamento',
    'pedagio',
    'onibus',
    'metro',
    'oficina',
    'carro',
  ],
  alimentacao: [
    'padaria',
    'ifood',
    'almoco',
    'jantar',
    'lanche',
    'cafe',
    'pizza',
    'pastel',
    'restaurante',
    'hamburguer',
  ],
  lazer: ['cinema', 'cerveja', 'bar', 'show', 'ingresso', 'balada', 'viagem'],
  educacao: ['curso', 'livro', 'escola', 'faculdade'],
  vestuario: ['roupa', 'camiseta', 'camisa', 'calca', 'sapato'],
};

// Palavras curtas só casam inteiras ("bar" não pode casar "barbeiro").
function hasKeyword(normalized: string, keyword: string) {
  const pattern = keyword.length <= 4 ? `\\b${keyword}\\b` : `\\b${keyword}`;
  return new RegExp(pattern).test(normalized);
}

export function classifyCategory(input: string, categories: Record<string, string>): string | null {
  const normalized = normalizeCaptureText(input);

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (!categories[category]) continue;
    if (keywords.some((keyword) => hasKeyword(normalized, keyword))) {
      return category;
    }
  }

  return categories.outro ? 'outro' : null;
}
