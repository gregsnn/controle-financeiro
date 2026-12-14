import { useMemo } from 'react';
import type { Revenue } from '../../../shared/domain/types';
import { isMonthInRange } from '../../../shared/lib/utils';

export function useActiveRevenues<T extends Revenue>(items: T[], currentMonthKey: string): T[] {
  return useMemo(
    () =>
      items.filter((item) => {
        if (item.active === false) return false;
        if (item.recurring === false) return item.startMonth === currentMonthKey;
        return isMonthInRange(currentMonthKey, item.startMonth, item.endMonth);
      }),
    [items, currentMonthKey]
  );
}
