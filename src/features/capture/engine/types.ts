import type { CardBillItem } from '../../../shared/domain/types';

export type CaptureIntent =
  | 'variableExpense'
  | 'fixedExpense'
  | 'installment'
  | 'revenue'
  | 'cardBill'
  | 'markAsPaid'
  | 'unknown';

export type CaptureConfidence = 'high' | 'medium' | 'low';

export type CaptureFieldValue = string | number | boolean | null | undefined;

export type CaptureFields = Record<string, CaptureFieldValue>;

export interface CaptureContext {
  currentMonthKey: string;
  cards: CardBillItem[];
  categories: Record<string, string>;
  paymentMethods: string[];
  paymentTargets?: CapturePaymentTarget[];
  /** Data local de hoje (`YYYY-MM-DD`); base de "hoje", "ontem" e "anteontem". */
  today?: string;
}

export interface CapturePaymentTarget {
  id: string;
  label: string;
  type: 'fixedExpense' | 'installment' | 'cardBill' | 'revenue';
  /** Valor do item no mês visto (receitas e fixas). */
  amount?: number;
  /** Já recebida/paga no mês visto. */
  done?: boolean;
  /** Fatura: qual será marcada ("Fatura fechada", "Fatura aberta"...). */
  detail?: string;
  /** Fatura ainda aberta: a prévia avisa antes de marcar (DADOS-17). */
  open?: boolean;
  /** Fatura ainda aberta: dia em que fecha. */
  closesDay?: number;
  /** Fixa no cartão: nome do cartão (o aviso de gasto repetido diz "no Nubank"). */
  cardName?: string;
}

export interface CaptureDraft {
  id: string;
  rawText: string;
  intent: CaptureIntent;
  confidence: CaptureConfidence;
  warnings: string[];
  fields: CaptureFields;
  missingFields: string[];
  alternatives: CaptureIntent[];
}

export interface CaptureResult {
  draft: CaptureDraft;
  executable: boolean;
  destinationLabel: string;
}

export interface CapturePreviewField {
  key: string;
  label: string;
  value: CaptureFieldValue;
  required?: boolean;
}

export interface CapturePreview {
  intent: CaptureIntent;
  title: string;
  summary: string;
  fields: CapturePreviewField[];
  canExecute: boolean;
  warnings: string[];
}

export interface CaptureExpected {
  amount?: number;
  /** `YYYY-MM-DD`; só quando a frase traz data explícita. */
  date?: string;
  /** id do cartão. */
  card?: string;
  category?: string;
  totalInstallments?: number;
  paymentMethod?: string;
}

export interface CaptureExample {
  input: string;
  expectedIntent: CaptureIntent;
  description: string;
  requiresReview?: boolean;
  expected?: CaptureExpected;
  tags?: string[];
}
