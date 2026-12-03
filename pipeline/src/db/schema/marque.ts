import { integer, pgTable, serial, text, varchar } from "drizzle-orm/pg-core";
import { enseigne } from "./enseigne.ts";

export const marque = pgTable("marque", {
  id: serial("id").primaryKey(),
  nom: varchar("nom", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  nbFiches: integer("nb_fiches").notNull().default(0),
  // Marque de distributeur : l'enseigne qui la vend en propre. Renseigné à la
  // curation (src/seed/marques.tsv), jamais deviné à l'ingestion.
  enseigneId: integer("enseigne_id").references(() => enseigne.id),
});

// Table d'alias : une clé de marque (cf. alias/marque.ts, cleMarque) pointe vers
// une entité.
// Une valeur brute inconnue ne crée jamais d'entité — elle part en triage.
export const marqueAlias = pgTable("marque_alias", {
  // `text` : valeur issue d'un champ libre, aucune longueur garantie (P2-6).
  valeurBrute: text("valeur_brute").primaryKey(),
  marqueId: integer("marque_id")
    .notNull()
    .references(() => marque.id),
});
