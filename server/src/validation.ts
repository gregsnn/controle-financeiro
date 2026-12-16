import type { Context } from 'hono';
import type { z } from 'zod';
import { ApiError } from './errors';

/** Lê o corpo JSON e valida; qualquer erro vira 400 com a lista de campos (sem eco do valor). */
export async function parseBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ApiError('invalid_request', 'Corpo precisa ser JSON válido.');
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ApiError('invalid_request', 'Dados inválidos.', {
      details: result.error.issues.slice(0, 20).map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }
  return result.data;
}
