import { integer, pgTable, serial, varchar } from "drizzle-orm/pg-core";

// Référentiel propre (10 catégories, 57 sous-catégories, 100 % remplies) :
// pas besoin d'alias/triage ici, contrairement à marque/enseigne/risque.
export const categorie = pgTable("categorie", {
  id: serial("id").primaryKey(),
  nom: varchar("nom", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
});

export const sousCategorie = pgTable("sous_categorie", {
  id: serial("id").primaryKey(),
  categorieId: integer("categorie_id")
    .notNull()
    .references(() => categorie.id),
  nom: varchar("nom", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
});
