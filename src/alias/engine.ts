import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { triage } from "../db/schema";

export type TypeAxe = "marque" | "enseigne" | "risque";

export function normaliserValeur(valeur: string): string {
  return valeur.trim().toLowerCase().replace(/\s+/g, " ");
}

// Piège n°5 — règle critique : une valeur brute inconnue ne crée jamais
// d'entité automatiquement (sinon : 6 182 pages marque, 8 643 pages
// enseigne). Elle est comptabilisée en file de triage pour résolution
// manuelle. `valeurBrute` est supposée déjà normalisée par l'appelant.
export async function enregistrerTriage(db: Db, typeAxe: TypeAxe, valeurBrute: string): Promise<void> {
  await db
    .insert(triage)
    .values({ valeurBrute, typeAxe, nbOccurrences: 1 })
    .onConflictDoUpdate({
      target: [triage.valeurBrute, triage.typeAxe],
      set: { nbOccurrences: sql`${triage.nbOccurrences} + 1`, vuA: sql`now()` },
    });
}
