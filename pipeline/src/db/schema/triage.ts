import { desc } from "drizzle-orm";
import { index, integer, pgEnum, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const triageAxe = pgEnum("triage_axe", ["marque", "enseigne", "risque", "zone"]);

// File d'attente des valeurs brutes sans alias connu. Une valeur brute
// inconnue ne crée jamais d'entité automatiquement (sinon : 6 182 pages
// marque, 8 643 pages enseigne). Incrémentée à chaque nouvelle occurrence
// plutôt que dupliquée.
export const triage = pgTable(
  "triage",
  {
    // `text` et non varchar(n) : ces valeurs viennent de champs libres qui
    // contiennent des adresses complètes (250 caractères constatés sur le
    // fichier réel, pour une limite qui était à 255). PostgreSQL ne tire
    // aucun gain de performance d'une longueur bornée.
    valeurBrute: text("valeur_brute").notNull(),
    typeAxe: triageAxe("type_axe").notNull(),
    nbOccurrences: integer("nb_occurrences").notNull().default(1),
    vuA: timestamp("vu_a", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.valeurBrute, table.typeAxe] }),
    // Dépiler la file par axe, du plus fréquent au plus rare.
    index("triage_axe_occurrences_idx").on(table.typeAxe, desc(table.nbOccurrences)),
  ],
);
