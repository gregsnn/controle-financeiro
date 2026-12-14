import { CARD_BILL_EXAMPLES } from './matrix/cardBill';
import { FIXED_EXAMPLES } from './matrix/fixed';
import { INSTALLMENT_EXAMPLES } from './matrix/installment';
import { MARK_AS_PAID_EXAMPLES } from './matrix/markAsPaid';
import { REVENUE_EXAMPLES } from './matrix/revenue';
import { UNKNOWN_EXAMPLES } from './matrix/unknown';
import { VARIABLE_EXAMPLES } from './matrix/variable';
import type { CaptureExample } from './types';

export const CAPTURE_EXAMPLES: CaptureExample[] = [
  ...VARIABLE_EXAMPLES,
  ...FIXED_EXAMPLES,
  ...INSTALLMENT_EXAMPLES,
  ...REVENUE_EXAMPLES,
  ...CARD_BILL_EXAMPLES,
  ...MARK_AS_PAID_EXAMPLES,
  ...UNKNOWN_EXAMPLES,
];
