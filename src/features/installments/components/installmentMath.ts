import type { InstallmentItem } from '../../../shared/domain/types';

export function progressOf(item: InstallmentItem) {
  return Math.min(
    100,
    Math.max(0, Math.round((item.currentInstallment / item.totalInstallments) * 100))
  );
}

export function totalAmountOf(item: InstallmentItem) {
  return Number(item.installmentValue || 0) * Number(item.totalInstallments || 0);
}

export function paidAmountOf(item: InstallmentItem) {
  return Number(item.installmentValue || 0) * Number(item.currentInstallment || 0);
}

export function remainingAmountOf(item: InstallmentItem) {
  return Math.max(0, totalAmountOf(item) - paidAmountOf(item));
}
