import { boolean, char, date, index, integer, pgTable, serial, varchar } from "drizzle-orm/pg-core";
import { fiche } from "./fiche";

// Une ligne par bloc '|' détecté dans identification_produits (ou par GTIN
// valide si un bloc en contient plusieurs). gtin_14 n'est renseigné que
// lorsque la clé de contrôle est validée ; gtin_brut conserve toujours la
// valeur telle qu'extraite, même invalide (ex. codes fictifs "1111111111151").
export const produitRappele = pgTable(
  "produit_rappele",
  {
    id: serial("id").primaryKey(),
    ficheId: integer("fiche_id")
      .notNull()
      .references(() => fiche.id),

    gtin14: char("gtin_14", { length: 14 }),
    gtinBrut: varchar("gtin_brut", { length: 32 }),
    gtinValide: boolean("gtin_valide").notNull(),

    lot: varchar("lot", { length: 255 }),
    dateLimite: date("date_limite"),
    // Texte libre : au-delà des 3 libellés dominants ("date de durabilité
    // minimale", "date limite de consommation", "date de consommation
    // recommandée"), 104 variantes existent dans la source. Jamais un enum.
    typeDate: varchar("type_date", { length: 255 }),
  },
  (table) => [
    index("produit_rappele_gtin_14_idx").on(table.gtin14),
    index("produit_rappele_fiche_id_idx").on(table.ficheId),
  ],
);
