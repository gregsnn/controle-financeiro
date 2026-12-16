import type { ApiUser } from '../../shared/api/contract';
import {
  ApiRequestError,
  createApiClient,
  type ApiClient,
} from '../../shared/persistence/rest/apiClient';
import { RestFinanceRepository } from '../../shared/persistence/rest/restFinanceRepository';
import { createFinanceStore, type FinanceStore } from '../../shared/state/financeStore';
import { createWriteQueue, installLifecycleFlush } from '../../shared/state/writeQueue';

export interface Session {
  /** Muda a cada entrada: o app é remontado com o store novo. */
  id: number;
  user: ApiUser;
  store: FinanceStore;
  /** Para de gravar e guarda o pendente no diário da conta (sair ou sessão expirada). */
  close(): void;
}

let sessionCount = 0;
let unauthorizedHandler: (() => void) | null = null;

/** Cliente único da API: um 401 em qualquer chamada leva de volta à tela de entrar. */
export const api: ApiClient = createApiClient({ onUnauthorized: () => unauthorizedHandler?.() });

export function onUnauthorized(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

/** Diário de gravações pendentes por conta: outra conta no mesmo aparelho não o herda. */
export const journalKeyFor = (userId: string) => `cf.pendingWrites.api.${userId}`;

/** Store da conta: dados no servidor, fila de escrita e diário próprios. */
export function openSession(user: ApiUser, client: ApiClient = api): Session {
  const repo = new RestFinanceRepository(client);
  const queue = createWriteQueue(repo, undefined, undefined, {
    journalStorage: typeof window !== 'undefined' ? window.localStorage : null,
    journalKey: journalKeyFor(user.id),
    recoverOverwrite: true,
  });
  const uninstall = installLifecycleFlush(queue);
  const store = createFinanceStore(repo, { queue, remote: repo });
  sessionCount += 1;
  return {
    id: sessionCount,
    user,
    store,
    close() {
      uninstall();
      queue.close();
    },
  };
}

/** Conta da sessão atual; `null` sem sessão (401). Outros erros sobem. */
export async function fetchCurrentUser(client: ApiClient = api): Promise<ApiUser | null> {
  try {
    const { user } = await client<{ user: ApiUser }>('/auth/me');
    return user;
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) return null;
    throw error;
  }
}

export async function authenticate(
  mode: 'login' | 'signup',
  credentials: { email: string; password: string },
  client: ApiClient = api
): Promise<ApiUser> {
  const { user } = await client<{ user: ApiUser }>(`/auth/${mode}`, {
    method: 'POST',
    body: credentials,
  });
  return user;
}

export async function logout(session: Session, client: ApiClient = api): Promise<void> {
  // Grava o pendente antes de sair; se falhar, fica no diário da conta para a próxima vez.
  await session.store.actions.flush().catch(() => undefined);
  session.close();
  await client('/auth/logout', { method: 'POST' }).catch(() => undefined);
}
