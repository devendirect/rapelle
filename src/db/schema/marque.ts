import { integer, pgTable, serial, varchar } from "drizzle-orm/pg-core";

export const marque = pgTable("marque", {
  id: serial("id").primaryKey(),
  nom: varchar("nom", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  nbFiches: integer("nb_fiches").notNull().default(0),
});

// Table d'alias : une valeur brute connue pointe vers une entité.
// Une valeur brute inconnue ne crée jamais d'entité — elle part en triage.
export const marqueAlias = pgTable("marque_alias", {
  valeurBrute: varchar("valeur_brute", { length: 255 }).primaryKey(),
  marqueId: integer("marque_id")
    .notNull()
    .references(() => marque.id),
});
