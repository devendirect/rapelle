import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { Env } from "../config/env.ts";
import * as schema from "./schema/index.ts";

// La bascule dev/prod tient uniquement à la forme de DATABASE_URL (pg
// distingue lui-même TCP et socket Unix via "?host=/chemin/du/socket") —
// aucune branche de code différente entre les deux environnements.
export function creerPool(env: Env): Pool {
  return new Pool({ connectionString: env.DATABASE_URL });
}

// Le pool est exposé séparément car certaines opérations (verrou consultatif
// de session) doivent tenir sur une connexion précise, alors que Drizzle en
// emprunte une différente à chaque requête.
export function creerDb(pool: Pool): Db {
  return drizzle(pool, { schema });
}

export function createDb(env: Env): Db {
  return creerDb(creerPool(env));
}

// Type non lié à une instance particulière : le paramètre `tx` reçu dans
// db.transaction(async (tx) => {...}) a exactement ce même type, ce qui
// permet aux fonctions de src/alias et src/ingest d'accepter indifféremment
// la connexion racine ou une transaction en cours.
export type Db = NodePgDatabase<typeof schema>;
