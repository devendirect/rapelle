import { integer, pgTable, primaryKey, serial, text, varchar } from "drizzle-orm/pg-core";
import { fiche } from "./fiche.ts";

export const risque = pgTable("risque", {
  id: serial("id").primaryKey(),
  libelle: varchar("libelle", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  famille: varchar("famille", { length: 255 }),
});

// Une valeur brute inconnue ne crée jamais d'entité — elle part en triage.
export const risqueAlias = pgTable("risque_alias", {
  // `text` : valeur issue d'un champ libre, aucune longueur garantie (P2-6).
  valeurBrute: text("valeur_brute").primaryKey(),
  risqueId: integer("risque_id")
    .notNull()
    .references(() => risque.id),
});

export const ficheRisque = pgTable(
  "fiche_risque",
  {
    ficheId: integer("fiche_id")
      .notNull()
      .references(() => fiche.id),
    risqueId: integer("risque_id")
      .notNull()
      .references(() => risque.id),
  },
  (table) => [primaryKey({ columns: [table.ficheId, table.risqueId] })],
);
