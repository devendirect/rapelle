import { boolean, char, date, index, integer, pgEnum, pgTable, serial, text, varchar } from "drizzle-orm/pg-core";
import { fiche } from "./fiche.ts";

// Une ligne par bloc '|' détecté dans identification_produits (ou par GTIN
// valide si un bloc en contient plusieurs). gtin_14 n'est renseigné que
// lorsque la clé de contrôle est validée ; gtin_brut conserve toujours la
// valeur telle qu'extraite, même invalide (ex. codes fictifs "1111111111151").
// Nature du champ lot (cf. parsing/lot) : le site n'affiche « comparez votre
// numéro de lot » que pour un lot précis, un début ou une plage de numéros.
export const typeLot = pgEnum("type_lot", [
  "precis",
  "tous",
  "liste",
  "prefixe",
  "suffixe",
  "plage",
  "periode",
  "description",
  "absent",
]);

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

    // `text` : la source plafonne aujourd'hui à 255 caractères, exactement la
    // limite précédente — aucune marge, et aucun gain à borner (P2-6).
    lot: text("lot"),
    typeLot: typeLot("type_lot").notNull().default("absent"),
    // Débuts, fins ou bornes de numéro selon type_lot ; le lot lui-même si précis.
    lotMotifs: text("lot_motifs").array(),
    // Période de vente, d'emballage ou de fabrication (véhicules) qui tient lieu de lot.
    periodeDebut: date("periode_debut"),
    periodeFin: date("periode_fin"),
    // Code non GTIN cité à la place du code-barres.
    reference: text("reference"),
    // EAN commençant par 2 : code interne au magasin (étiquette de prix, rayon
    // à la coupe), absent de l'emballage du fabricant.
    gtinMagasin: boolean("gtin_magasin").notNull().default(false),
    dateLimite: date("date_limite"),
    // Fin d'une fourchette de dates limites (« du 06/11 au 15/11 »).
    dateLimiteFin: date("date_limite_fin"),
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
