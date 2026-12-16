import { useCallback, useEffect, useState } from 'react';
import type { IconName } from '../shared/ui/icons/Icon';
import type { AppMessageKey } from './i18n';

/** Os quatro destinos do app, endereçados por hash (`#/hoje`, `#/lancamentos`...). */
export type RouteId = 'hoje' | 'lancamentos' | 'compromissos' | 'cartoes';

export interface Destination {
  id: RouteId;
  labelKey: AppMessageKey;
  icon: IconName;
}

export const DESTINATIONS: readonly Destination[] = [
  { id: 'hoje', labelKey: 'nav.hoje', icon: 'today' },
  { id: 'lancamentos', labelKey: 'nav.lancamentos', icon: 'list' },
  { id: 'compromissos', labelKey: 'nav.compromissos', icon: 'cal' },
  { id: 'cartoes', labelKey: 'nav.cartoes', icon: 'card' },
];

export const DEFAULT_ROUTE: RouteId = 'hoje';

export interface Route {
  id: RouteId;
  /** Parâmetros depois de `?` (ex.: `#/compromissos?novo=receita`). */
  params: Record<string, string>;
}

const ROUTE_IDS = new Set<string>(DESTINATIONS.map((destination) => destination.id));

/** Nomes alternativos: a tela Compromissos virou "Contas do mês" (`#/contas` também abre). */
const ROUTE_ALIASES: Record<string, RouteId> = { contas: 'compromissos' };

/** Lê a rota do hash. Links de importação (`#import=`) e hashes desconhecidos caem em Hoje. */
export function parseRoute(hash: string): Route {
  const match = /^#\/([a-z]+)(?:\?(.*))?$/.exec(hash);
  const id = match ? (ROUTE_ALIASES[match[1]] ?? match[1]) : '';
  if (!match || !ROUTE_IDS.has(id)) return { id: DEFAULT_ROUTE, params: {} };
  const params = Object.fromEntries(new URLSearchParams(match[2] ?? ''));
  return { id: id as RouteId, params };
}

export function routeHash(id: RouteId, params: Record<string, string> = {}): string {
  const query = new URLSearchParams(params).toString();
  return `#/${id}${query ? `?${query}` : ''}`;
}

/** Rota atual, sincronizada com `location.hash` (voltar/avançar do navegador funcionam). */
export function useRoute() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));

  useEffect(() => {
    const handleChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', handleChange);
    return () => window.removeEventListener('hashchange', handleChange);
  }, []);

  const navigate = useCallback((id: RouteId, params: Record<string, string> = {}) => {
    const hash = routeHash(id, params);
    if (window.location.hash !== hash) window.location.hash = hash;
    setRoute({ id, params });
  }, []);

  /** Troca a rota sem criar entrada no histórico (ex.: tirar `?novo=` depois de usá-lo). */
  const replace = useCallback((id: RouteId, params: Record<string, string> = {}) => {
    window.history.replaceState(window.history.state, '', routeHash(id, params));
    setRoute({ id, params });
  }, []);

  return { route, navigate, replace };
}
