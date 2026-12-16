import { createDb } from '../src/db';
import { migrate } from '../src/migrate';

/** Banco de teste limpo a cada execução: apaga o schema e aplica as migrações. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url)
    throw new Error(
      'Defina TEST_DATABASE_URL (Postgres de teste) para rodar os testes do servidor'
    );
  const sql = createDb(url, { max: 1 });
  await sql.unsafe('drop schema public cascade; create schema public;');
  await migrate(sql);
  await sql.end();
}
