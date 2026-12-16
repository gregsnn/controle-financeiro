import { hash, verify } from '@node-rs/argon2';
import { ApiError } from './errors';

// Argon2id (padrão da biblioteca) com os parâmetros mínimos da OWASP: 19 MiB, 2 passadas.
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
// Hash de uma senha qualquer: quem tenta um e-mail que não existe espera o mesmo tempo.
const DUMMY_HASH = await hash('senha-que-ninguem-usa', OPTIONS);

/**
 * Argon2 gasta CPU e memória de propósito. Para uma enxurrada de logins não derrubar o
 * servidor, no máximo 4 hashes rodam juntos e 32 esperam; o resto recebe 429.
 */
const MAX_RUNNING = 4;
const MAX_WAITING = 32;
let running = 0;
const waiting: Array<() => void> = [];

async function limited<T>(op: () => Promise<T>): Promise<T> {
  if (running >= MAX_RUNNING) {
    if (waiting.length >= MAX_WAITING) {
      throw new ApiError('rate_limited', 'Muitas tentativas agora. Tente de novo em instantes.', {
        retryAfter: 2,
      });
    }
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  running += 1;
  try {
    return await op();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

export function hashPassword(password: string): Promise<string> {
  return limited(() => hash(password, OPTIONS));
}

/** Confere a senha; sem hash (e-mail inexistente), gasta o mesmo tempo e devolve false. */
export async function verifyPassword(stored: string | null, password: string): Promise<boolean> {
  const ok = await limited(() => verify(stored ?? DUMMY_HASH, password));
  return stored !== null && ok;
}
