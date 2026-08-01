import { integer, pgEnum, pgTable, primaryKey, timestamp, varchar } from "drizzle-orm/pg-core";

export const triageAxe = pgEnum("triage_axe", ["marque", "enseigne", "risque"]);

// File d'attente des valeurs brutes sans alias connu. Une valeur brute
// inconnue ne crée jamais d'entité automatiquement (sinon : 6 182 pages
// marque, 8 643 pages enseigne). Incrémentée à chaque nouvelle occurrence
// plutôt que dupliquée.
export const triage = pgTable(
  "triage",
  {
    valeurBrute: varchar("valeur_brute", { length: 255 }).notNull(),
    typeAxe: triageAxe("type_axe").notNull(),
    nbOccurrences: integer("nb_occurrences").notNull().default(1),
    vuA: timestamp("vu_a", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.valeurBrute, table.typeAxe] })],
);
