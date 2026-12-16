/** Configuração lida das variáveis de ambiente. Segredos nunca ficam no código. */
export interface Config {
  port: number;
  databaseUrl: string;
  /** Endereço público do app (ex.: https://cf.exemplo.com): só ele pode escrever na API. */
  appOrigin: string;
  /** Cookie só por HTTPS. Desligado apenas em desenvolvimento local. */
  cookieSecure: boolean;
  dbPoolMax: number;
  /** Atrás de um proxy (Render, Fly...): o IP real vem do cabeçalho X-Forwarded-For. */
  trustProxy: boolean;
  /** Se definida, só estes e-mails podem criar conta (o app é para poucas pessoas). */
  allowedEmails: string[] | null;
  /** Pasta com o app já compilado (`dist`): o servidor entrega app e API no mesmo endereço. */
  staticDir: string | null;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL não definida');
  const production = env.NODE_ENV === 'production';
  const appOrigin = env.APP_ORIGIN ?? (production ? '' : 'http://localhost:3000');
  if (!appOrigin) throw new Error('APP_ORIGIN não definida');
  return {
    port: Number(env.PORT ?? 8787),
    databaseUrl,
    appOrigin,
    cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : production,
    dbPoolMax: Number(env.DB_POOL_MAX ?? 10),
    trustProxy: env.TRUST_PROXY === 'true',
    allowedEmails: env.ALLOWED_EMAILS
      ? env.ALLOWED_EMAILS.split(',')
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean)
      : null,
    staticDir: env.STATIC_DIR || null,
  };
}
