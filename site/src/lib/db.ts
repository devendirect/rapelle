import pg from "pg";

// Les colonnes `date` restent des chaînes « AAAA-MM-JJ » : converties en Date,
// elles seraient décalées par le fuseau horaire (le 1er décembre affiché le 30 novembre).
pg.types.setTypeParser(1082, (valeur: string) => valeur);

let pool: pg.Pool | undefined;

function base(): pg.Pool {
  if (!pool) {
    const url = import.meta.env?.DATABASE_URL ?? process.env["DATABASE_URL"];
    if (!url) throw new Error("DATABASE_URL est requis (voir site/.env)");
    pool = new pg.Pool({ connectionString: url, max: 10 });
  }
  return pool;
}

export async function lignes<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const resultat = await base().query(sql, params);
  return resultat.rows as T[];
}

export async function ligne<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await lignes<T>(sql, params))[0];
}
