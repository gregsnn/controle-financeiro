import { createContext, useContext } from 'react';
import type { ApiUser } from '../../../shared/api/contract';

export interface SessionInfo {
  user: ApiUser;
  logout(): void;
}

export const SessionContext = createContext<SessionInfo | null>(null);

/** Conta logada (modo com servidor); `null` quando os dados ficam só no navegador. */
export function useSession(): SessionInfo | null {
  return useContext(SessionContext);
}
