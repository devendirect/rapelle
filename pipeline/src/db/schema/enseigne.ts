import { integer, pgEnum, pgTable, primaryKey, serial, text, varchar } from "drizzle-orm/pg-core";
import { fiche } from "./fiche.ts";

// "generique" pour les valeurs comme "gms", "grossistes", "pharmacies",
// "tous distributeurs" — ce ne sont pas des enseignes, mais on ne veut pas
// les perdre ni les confondre avec de vraies enseignes.
export const enseigneType = pgEnum("enseigne_type", ["enseigne", "generique"]);

export const enseigne = pgTable("enseigne", {
  id: serial("id").primaryKey(),
  nom: varchar("nom", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  type: enseigneType("type").notNull(),
});

// Une valeur brute inconnue ne crée jamais d'entité — elle part en triage.
export const enseigneAlias = pgTable("enseigne_alias", {
  // `text` : c'est ici que la contrainte était la plus tendue (250/255) —
  // le champ distributeurs contient des adresses postales complètes (P2-6).
  valeurBrute: text("valeur_brute").primaryKey(),
  enseigneId: integer("enseigne_id")
    .notNull()
    .references(() => enseigne.id),
});

export const ficheEnseigne = pgTable(
  "fiche_enseigne",
  {
    ficheId: integer("fiche_id")
      .notNull()
      .references(() => fiche.id),
    enseigneId: integer("enseigne_id")
      .notNull()
      .references(() => enseigne.id),
    // Points de vente précis cités pour cette enseigne ("e leclerc ares"),
    // tels qu'écrits dans la source. Vide quand seule l'enseigne est nommée.
    pointsDeVente: text("points_de_vente").array(),
  },
  (table) => [primaryKey({ columns: [table.ficheId, table.enseigneId] })],
);
