import { VARIABLE_CATEGORIES } from '../../../shared/ui/constants';
import { classifyCategory } from './categoryClassifier';

/** Categoria pelo nome do gasto, como o Anotar sugere ("Farmácia" → saúde). */
export function suggestExpenseCategory(name: string): string {
  return classifyCategory(name, VARIABLE_CATEGORIES) ?? 'outro';
}
