import { boolean, index, integer, pgTable, primaryKey, text, varchar } from "drizzle-orm/pg-core";
import { fiche } from "./fiche.ts";

// Référentiel stable (18 régions, 101 départements), semé depuis le code.
export const region = pgTable("region", {
  code: varchar("code", { length: 3 }).primaryKey(),
  nom: varchar("nom", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
});

export const departement = pgTable("departement", {
  // Varchar et non entier : "2A", "2B", et les zéros de tête ("01").
  code: varchar("code", { length: 3 }).primaryKey(),
  nom: varchar("nom", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  regionCode: varchar("region_code", { length: 3 })
    .notNull()
    .references(() => region.code),
});

// Départements où la fiche a été vendue. Vide quand la vente est nationale
// (cf. fiche.vente_france_entiere) : inutile d'y écrire 101 lignes.
export const ficheDepartement = pgTable(
  "fiche_departement",
  {
    ficheId: integer("fiche_id")
      .notNull()
      .references(() => fiche.id),
    departementCode: varchar("departement_code", { length: 3 })
      .notNull()
      .references(() => departement.code),
    // Département obtenu seulement en développant une région citée.
    parRegion: boolean("par_region").notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.ficheId, table.departementCode] }),
    // Accès principal du site : « les rappels de mon département ».
    index("fiche_departement_departement_idx").on(table.departementCode),
  ],
);

// Rattachement curé d'un fragment de zone non reconnu (ville homonyme,
// lieu-dit...) vers un ou plusieurs départements. Alimenté depuis le triage.
export const zoneAlias = pgTable(
  "zone_alias",
  {
    valeurBrute: text("valeur_brute").notNull(),
    departementCode: varchar("departement_code", { length: 3 })
      .notNull()
      .references(() => departement.code),
  },
  (table) => [primaryKey({ columns: [table.valeurBrute, table.departementCode] })],
);
