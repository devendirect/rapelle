import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { Env } from "../config/env";
import * as schema from "./schema/index";

// La bascule dev/prod tient uniquement à la forme de DATABASE_URL (pg
// distingue lui-même TCP et socket Unix via "?host=/chemin/du/socket") —
// aucune branche de code différente entre les deux environnements.
export function createDb(env: Env): Db {
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  return drizzle(pool, { schema });
}

// Type non lié à une instance particulière : le paramètre `tx` reçu dans
// db.transaction(async (tx) => {...}) a exactement ce même type, ce qui
// permet aux fonctions de src/alias et src/ingest d'accepter indifféremment
// la connexion racine ou une transaction en cours.
export type Db = NodePgDatabase<typeof schema>;
