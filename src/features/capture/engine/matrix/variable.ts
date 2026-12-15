import type { CaptureExample } from '../types';
import { example as e } from './helpers';

const V = 'variableExpense' as const;

export const VARIABLE_EXAMPLES: CaptureExample[] = [
  e('uber 32 pix', V, 'corrida com pix', {
    expected: { amount: 32, paymentMethod: 'pix', category: 'transporte' },
  }),
  e('mercado 230 nubank', V, 'mercado no cartão', {
    expected: { amount: 230, card: 'nubank', category: 'casa' },
  }),
  e('ifood 45,90 nubank', V, 'delivery com centavos', {
    expected: { amount: 45.9, card: 'nubank', category: 'alimentacao' },
  }),
  e('almoço 38 vr', V, 'almoço no VR', { expected: { amount: 38, category: 'alimentacao' } }),
  e('racao 89,90 pet', V, 'ração sem acento', { expected: { amount: 89.9, category: 'pet' } }),
  e('padaria 12,50', V, 'padaria', { expected: { amount: 12.5, category: 'casa' } }),
  e('gasolina 150 debito', V, 'combustível no débito', {
    expected: { amount: 150, paymentMethod: 'debito', category: 'transporte' },
  }),
  e('farmacia R$ 47,30', V, 'valor com R$', { expected: { amount: 47.3, category: 'saude' } }),
  e('cinema 60 pix', V, 'lazer', {
    expected: { amount: 60, paymentMethod: 'pix', category: 'lazer' },
  }),
  e('R$ 25 cafe', V, 'R$ antes do texto', { expected: { amount: 25, category: 'alimentacao' } }),
  e('mercado 1.234,56 itau', V, 'milhar com vírgula', {
    expected: { amount: 1234.56, card: 'itau', category: 'casa' },
  }),
  e('30 reais uber', V, 'valor por extenso', { expected: { amount: 30, category: 'transporte' } }),
  e('conserto do carro 1k pix', V, 'valor em k', {
    expected: { amount: 1000, paymentMethod: 'pix', category: 'transporte' },
  }),
  e('uber 28 ontem', V, 'ontem', {
    expected: { amount: 28, date: '2026-12-13', category: 'transporte' },
    tags: ['date'],
  }),
  e('ifood hoje 52 inter', V, 'hoje', {
    expected: { amount: 52, date: '2026-12-14', card: 'inter', category: 'alimentacao' },
    tags: ['date'],
  }),
  e('dentista 180 10/12', V, 'dd/mm', {
    expected: { amount: 180, date: '2026-12-10', category: 'saude' },
    tags: ['date'],
  }),
  e('pizza 79 anteontem', V, 'anteontem', {
    expected: { amount: 79, date: '2026-12-12', category: 'alimentacao' },
    tags: ['date'],
  }),
  e('barbeiro 45 dia 5', V, 'dia do mês', {
    expected: { amount: 45, date: '2026-12-05' },
    tags: ['date'],
  }),
  e('padaria 18,30 03/12/2026', V, 'dd/mm/aaaa', {
    expected: { amount: 18.3, date: '2026-12-03', category: 'casa' },
    tags: ['date'],
  }),
  e('farmacia 64 dia 2 de dezembro', V, 'dia por extenso', {
    expected: { amount: 64, date: '2026-12-02', category: 'saude' },
    tags: ['date'],
  }),
  e('estacionamento 15 pix', V, 'estacionamento', {
    expected: { amount: 15, paymentMethod: 'pix', category: 'transporte' },
  }),
  e('pet shop 120 c6', V, 'pet shop no c6', {
    expected: { amount: 120, card: 'c6', category: 'pet' },
  }),
  e('veterinario 250 nubank', V, 'veterinário', {
    expected: { amount: 250, card: 'nubank', category: 'pet' },
  }),
  e('mercado 87,3', V, 'um decimal', { expected: { amount: 87.3, category: 'casa' } }),
  e('supermercado 412,18 debito', V, 'supermercado', {
    expected: { amount: 412.18, paymentMethod: 'debito', category: 'casa' },
  }),
  e('uber 19,9 nu', V, 'apelido nu', {
    expected: { amount: 19.9, card: 'nubank', category: 'transporte' },
  }),
  e('99pop 22 pix', V, 'app de corrida colado ao número', {
    expected: { amount: 22, paymentMethod: 'pix', category: 'transporte' },
  }),
  e('cafe 9 hoje', V, 'café hoje', {
    expected: { amount: 9, date: '2026-12-14', category: 'alimentacao' },
    tags: ['date'],
  }),
  e('lanche 23,50 vr', V, 'lanche no VR', { expected: { amount: 23.5, category: 'alimentacao' } }),
  e('remedio 38,40 itaú', V, 'cartão com acento', {
    expected: { amount: 38.4, card: 'itau', category: 'saude' },
  }),
  e('jantar 156 inter ontem', V, 'jantar ontem', {
    expected: { amount: 156, card: 'inter', date: '2026-12-13', category: 'alimentacao' },
    tags: ['date'],
  }),
  e('academia dia 13 89,90', V, 'dia antes do valor', {
    expected: { amount: 89.9, date: '2026-12-13' },
    tags: ['date'],
  }),
  e('R$12 pao', V, 'R$ colado', { expected: { amount: 12 } }),
  e('pedagio 8,70 pix', V, 'pedágio', {
    expected: { amount: 8.7, paymentMethod: 'pix', category: 'transporte' },
  }),
  e('livro 54,90 c6', V, 'livro', { expected: { amount: 54.9, card: 'c6', category: 'educacao' } }),
  e('curso 2 mil nubank', V, 'mil por extenso', {
    expected: { amount: 2000, card: 'nubank', category: 'educacao' },
  }),
  e('camiseta 79,90 inter', V, 'roupa', {
    expected: { amount: 79.9, card: 'inter', category: 'vestuario' },
  }),
  e('mercadp 130 pix', V, 'erro de digitação em mercado', {
    expected: { amount: 130, paymentMethod: 'pix' },
  }),
  e('uber 45 pix ontem', V, 'pix e ontem', {
    expected: { amount: 45, paymentMethod: 'pix', date: '2026-12-13', category: 'transporte' },
    tags: ['date'],
  }),
  e('cerveja 36 debito', V, 'bar', {
    expected: { amount: 36, paymentMethod: 'debito', category: 'lazer' },
  }),
  e('gastei 70 no mercado', V, 'verbo gastei', { expected: { amount: 70, category: 'casa' } }),
  e('comprei remedio 52 nubank', V, 'verbo comprei', {
    expected: { amount: 52, card: 'nubank', category: 'saude' },
  }),
  e('onibus 5,50', V, 'passagem', { expected: { amount: 5.5, category: 'transporte' } }),
  e('1.500 conserto notebook pix', V, 'milhar sem centavos', {
    expected: { amount: 1500, paymentMethod: 'pix' },
  }),
  e('ifood 61,80 c6 hoje', V, 'delivery c6 hoje', {
    expected: { amount: 61.8, card: 'c6', date: '2026-12-14', category: 'alimentacao' },
    tags: ['date'],
  }),
  e('mercado 15 reais', V, 'reais no fim', { expected: { amount: 15, category: 'casa' } }),
  e('feira 48 pix', V, 'feira', { expected: { amount: 48, paymentMethod: 'pix' } }),
  e('taxi 37,5', V, 'táxi', { expected: { amount: 37.5, category: 'transporte' } }),
  e('hospital 320 itau', V, 'saúde', {
    expected: { amount: 320, card: 'itau', category: 'saude' },
  }),
  e('presente 150 inter', V, 'presente', { expected: { amount: 150, card: 'inter' } }),
  e('estacionamento 12 dia 11', V, 'dia 11', {
    expected: { amount: 12, date: '2026-12-11', category: 'transporte' },
    tags: ['date'],
  }),
  e('sorvete 14 pix 08/12', V, 'dd/mm no fim', {
    expected: { amount: 14, paymentMethod: 'pix', date: '2026-12-08' },
    tags: ['date'],
  }),
  e('mercado 99,99 nubank 2 de dezembro', V, 'dia e mês', {
    expected: { amount: 99.99, card: 'nubank', date: '2026-12-02', category: 'casa' },
    tags: ['date'],
  }),
  e('uber 41 nubank', V, 'corrida no cartão', {
    expected: { amount: 41, card: 'nubank', category: 'transporte' },
  }),
  e('banho e tosa 90 pix', V, 'pet banho', {
    expected: { amount: 90, paymentMethod: 'pix', category: 'pet' },
  }),
  e('farmacia 23,45 debito', V, 'farmácia no débito', {
    expected: { amount: 23.45, paymentMethod: 'debito', category: 'saude' },
  }),
  e('mercado 2k nubank', V, 'mercado grande em k', {
    expected: { amount: 2000, card: 'nubank', category: 'casa' },
  }),
  e('pastel 10 pix', V, 'pastel', {
    expected: { amount: 10, paymentMethod: 'pix', category: 'alimentacao' },
  }),
  e('Uber 33,20 C6', V, 'maiúsculas', {
    expected: { amount: 33.2, card: 'c6', category: 'transporte' },
  }),
  e('bar 85 pix ontem', V, 'bar ontem', {
    expected: { amount: 85, paymentMethod: 'pix', date: '2026-12-13', category: 'lazer' },
    tags: ['date'],
  }),
  e('oficina 480 em dinheiro', V, 'dinheiro', {
    expected: { amount: 480, paymentMethod: 'dinheiro', category: 'transporte' },
  }),
  // Etapa 3 (DADOS-05/06/10/11): frases comuns que perdiam o valor ou sujavam o nome.
  // Hoje é segunda, 14/12/2026: "sexta" é 11/12, "sábado" 12/12, "domingo" 13/12.
  e('uber 15 crédito', V, 'crédito sem dizer o cartão (pede o cartão)', {
    expected: { amount: 15, paymentMethod: 'cartao', category: 'transporte' },
    requiresReview: true,
  }),
  e('mercado 54 amanhã', V, 'amanhã depois do valor', {
    expected: { amount: 54, date: '2026-12-15' },
    tags: ['date'],
  }),
  e('amanhã mercado 54', V, 'amanhã antes do nome', {
    expected: { amount: 54, date: '2026-12-15' },
    tags: ['date'],
  }),
  e('padaria 12 sexta', V, 'dia da semana depois do valor', {
    expected: { amount: 12, date: '2026-12-11', category: 'casa' },
    tags: ['date'],
  }),
  e('cafe 5 sábado', V, 'sábado com acento', {
    expected: { amount: 5, date: '2026-12-12', category: 'alimentacao' },
    tags: ['date'],
  }),
  e('sexta uber 20', V, 'dia da semana antes do nome', {
    expected: { amount: 20, date: '2026-12-11', category: 'transporte' },
    tags: ['date'],
  }),
  e('pizza 60 domingo itau', V, 'domingo e cartão', {
    expected: { amount: 60, date: '2026-12-13', card: 'itau', category: 'alimentacao' },
    tags: ['date'],
  }),
  e('lanche 9 sexta-feira', V, 'sexta-feira com hífen', {
    expected: { amount: 9, date: '2026-12-11', category: 'alimentacao' },
    tags: ['date'],
  }),
  e('uber 15 nu', V, 'apelido do Nubank', {
    expected: { amount: 15, card: 'nubank', category: 'transporte' },
  }),
  e('uber 18 roxinho', V, 'outro apelido do Nubank', {
    expected: { amount: 18, card: 'nubank', category: 'transporte' },
  }),
  e('mercado 100 espécie', V, 'espécie é dinheiro', {
    expected: { amount: 100, paymentMethod: 'dinheiro', category: 'casa' },
  }),
  e('mercado 100 dinheiro', V, 'dinheiro depois do valor', {
    expected: { amount: 100, paymentMethod: 'dinheiro', category: 'casa' },
  }),
  e('almoço 32 va', V, 'vale-alimentação', {
    expected: { amount: 32, paymentMethod: 'vale', category: 'alimentacao' },
  }),
  e('mercado 41 5/12/2026', V, 'data com ano de 4 dígitos', {
    expected: { amount: 41, date: '2026-12-05', category: 'casa' },
    tags: ['date'],
  }),
  e('mercado 40 05/12/26', V, 'data com ano de 2 dígitos', {
    expected: { amount: 40, date: '2026-12-05', category: 'casa' },
    tags: ['date'],
  }),
  e('gastei 50 no ifood', V, 'verbo e preposição', {
    expected: { amount: 50, category: 'alimentacao' },
  }),
  e('uber 22 xyz', V, 'palavra desconhecida depois do valor não apaga o valor', {
    expected: { amount: 22, category: 'transporte' },
    requiresReview: true,
  }),
];
