import { ApiError } from './errors';

/**
 * Limite de requisições em memória (janela deslizante simples por chave). Basta para uma
 * instância; com várias, trocar por um contador no Postgres ou no Redis.
 */
export function createRateLimiter(opts: { limit: number; windowMs: number; maxKeys?: number }) {
  const hits = new Map<string, number[]>();
  const maxKeys = opts.maxKeys ?? 50_000;

  return {
    /** Conta uma requisição; lança `rate_limited` se passar do limite. */
    hit(key: string, now = Date.now()): void {
      const since = now - opts.windowMs;
      const recent = (hits.get(key) ?? []).filter((at) => at > since);
      if (recent.length >= opts.limit) {
        hits.set(key, recent);
        const retryAfter = Math.ceil((recent[0] + opts.windowMs - now) / 1000);
        throw new ApiError('rate_limited', 'Muitas requisições. Tente de novo em instantes.', {
          retryAfter,
        });
      }
      recent.push(now);
      hits.delete(key);
      hits.set(key, recent);
      // Memória limitada: descarta as chaves mais antigas.
      while (hits.size > maxKeys) hits.delete(hits.keys().next().value as string);
    },
    reset(): void {
      hits.clear();
    },
  };
}

export type RateLimiter = ReturnType<typeof createRateLimiter>;
