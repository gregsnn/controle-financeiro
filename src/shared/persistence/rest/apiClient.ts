import type { ApiErrorBody, ApiErrorCode } from '../../api/contract';

/** Erro de uma chamada à API, com o código do contrato (ou `network` sem resposta). */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | 'network';

  constructor(status: number, code: ApiErrorCode | 'network', message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface ApiClientOptions {
  /** Prefixo das rotas (padrão: `/api/v1`, no mesmo endereço do app). */
  baseUrl?: string;
  fetch?: Fetch;
  /** Chamado quando a sessão acaba (401): o app volta para a tela de entrar. */
  onUnauthorized?: () => void;
  timeoutMs?: number;
}

export type ApiClient = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;

export function createApiClient(opts: ApiClientOptions = {}): ApiClient {
  const baseUrl = opts.baseUrl ?? '/api/v1';
  const doFetch: Fetch = opts.fetch ?? ((input, init) => fetch(input, init));
  const timeoutMs = opts.timeoutMs ?? 15_000;

  return async function request<T>(path: string, init: { method?: string; body?: unknown } = {}) {
    let res: Response;
    try {
      res = await doFetch(`${baseUrl}${path}`, {
        method: init.method ?? 'GET',
        credentials: 'same-origin',
        headers: init.body === undefined ? undefined : { 'content-type': 'application/json' },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new ApiRequestError(0, 'network', 'Sem conexão com o servidor.');
    }
    if (res.status === 204) return undefined as T;
    const body = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
      const error = (body as ApiErrorBody | null)?.error;
      if (res.status === 401) opts.onUnauthorized?.();
      throw new ApiRequestError(
        res.status,
        error?.code ?? 'internal',
        error?.message ?? `Erro ${res.status}`
      );
    }
    return body as T;
  };
}
