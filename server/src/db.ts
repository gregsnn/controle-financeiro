import postgres from 'postgres';

export type Sql = postgres.Sql;

const OID = { int8: 20, date: 1082, timestamptz: 1184 } as const;

/**
 * Pool do Postgres com limites: nenhuma consulta passa de 2 s no servidor (statement_timeout),
 * nenhuma espera mais de 3 s por conexão, e colunas em snake_case viram camelCase.
 * Datas voltam como texto (`YYYY-MM-DD`), instantes como ISO e centavos (bigint) como número.
 */
export function createDb(url: string, opts: { max?: number } = {}): Sql {
  return postgres(url, {
    max: opts.max ?? 10,
    idle_timeout: 30,
    connect_timeout: 10,
    queue_timeout: 3,
    query_timeout: 5,
    onnotice: () => undefined,
    connection: { statement_timeout: 2000, application_name: 'controle-financeiro' },
    transform: { ...postgres.camel, undefined: null },
    types: {
      int8: {
        to: OID.int8,
        from: [OID.int8],
        serialize: (value: number) => String(value),
        parse: (value: string) => Number(value),
      },
      date: {
        to: OID.date,
        from: [OID.date],
        serialize: (value: string) => value,
        parse: (value: string) => value,
      },
      timestamptz: {
        to: OID.timestamptz,
        from: [OID.timestamptz],
        serialize: (value: string) => value,
        parse: (value: string) => new Date(value).toISOString(),
      },
    },
  });
}
