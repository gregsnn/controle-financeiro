import { useSyncExternalStore } from 'react';

/** `true` enquanto a media query casa. Sem `matchMedia` (testes), devolve `false`. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => {};
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
    () => false
  );
}

export const DESKTOP_QUERY = '(min-width: 1024px)';

export const useIsDesktop = () => useMediaQuery(DESKTOP_QUERY);

/** Monitor ultrawide (TELAS-13): Hoje em 3 colunas. */
export const WIDE_QUERY = '(min-width: 2400px)';

export const useIsWide = () => useMediaQuery(WIDE_QUERY);
