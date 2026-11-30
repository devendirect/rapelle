import {
  boolean,
  char,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { categorie, sousCategorie } from "./categorie";
import { marque } from "./marque";

export const ficheStatut = pgEnum("fiche_statut", ["en_cours", "close", "inconnu"]);

// Traçabilité du piège n°2 : d'où vient la date de fin de procédure retenue.
export const resolutionDateFin = pgEnum("resolution_date_fin", [
  "champ_structure",
  "texte_libre",
  "absente",
]);

// Une ligne par fiche RappelConso (pas de dénormalisation par produit —
// voir produit_rappele pour le détail par code-barres).
export const fiche = pgTable(
  "fiche",
  {
    id: serial("id").primaryKey(),

    // Identifiants de la source. numero_fiche est opaque : 6 formats
    // coexistent dans la source (####-##-####, a##/#####/##, sr/#####/##,
    // info/#####/##, or/#####/##, em/#####/##) — ne jamais en extraire de structure.
    numeroFiche: varchar("numero_fiche", { length: 32 }).notNull().unique(),
    sourceId: integer("source_id").notNull().unique(),
    rappelGuid: varchar("rappel_guid", { length: 64 }).notNull().unique(),

    // Hash du dernier payload observé, dupliqué depuis le snapshot le plus
    // récent (écrits dans la même transaction). Permet de détecter en une
    // seule requête, pour l'ensemble des fiches, celles qui n'ont pas changé.
    contenuHash: char("contenu_hash", { length: 64 }).notNull(),

    statut: ficheStatut("statut").notNull().default("inconnu"),
    datePublication: timestamp("date_publication", { withTimezone: true }).notNull(),
    dateFinProcedure: date("date_fin_procedure"),
    dateFinProcedureResolueDe: resolutionDateFin("date_fin_procedure_resolue_de")
      .notNull()
      .default("absente"),

    natureJuridiqueRappel: varchar("nature_juridique_rappel", { length: 255 }),
    categorieId: integer("categorie_id").references(() => categorie.id),
    sousCategorieId: integer("sous_categorie_id").references(() => sousCategorie.id),
    marqueId: integer("marque_id").references(() => marque.id),

    libelle: varchar("libelle", { length: 1024 }).notNull(),
    modelesOuReferences: text("modeles_ou_references"),
    // Nullable malgré ~100 % de remplissage : 1 fiche/18 276 l'a à null
    // dans la source (a12/01630/24, origine RAPEX).
    motifRappel: text("motif_rappel"),
    conditionnements: text("conditionnements"),

    dateDebutCommercialisation: date("date_debut_commercialisation"),
    dateFinCommercialisation: date("date_fin_commercialisation"),
    temperatureConservation: text("temperature_conservation"),
    marqueSalubrite: text("marque_salubrite"),

    informationsComplementaires: text("informations_complementaires"),
    zoneGeographiqueTexte: text("zone_geographique_texte"),
    preconisationsSanitaires: text("preconisations_sanitaires"),
    descriptionComplementaireRisque: text("description_complementaire_risque"),
    conduitesATenirParLeConsommateur: text("conduites_a_tenir_par_le_consommateur"),
    numeroContact: varchar("numero_contact", { length: 64 }),
    modalitesDeCompensation: text("modalites_de_compensation"),
    informationsComplementairesPubliques: text("informations_complementaires_publiques"),

    // liens_vers_les_images est une chaîne source unique séparée par '|' —
    // splittée à l'ingestion en tableau.
    liensImages: text("liens_images").array(),
    lienListeProduits: text("lien_liste_produits"),
    lienListeDistributeurs: text("lien_liste_distributeurs"),
    lienAffichettePdf: text("lien_affichette_pdf").notNull(),
    lienFicheRappel: text("lien_fiche_rappel").notNull(),

    // Piège n°3 : une fiche disparue du fichier n'est jamais supprimée.
    presenteDansSource: boolean("presente_dans_source").notNull().default(true),
    derniereObservation: timestamp("derniere_observation", { withTimezone: true }).notNull(),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("fiche_statut_idx").on(table.statut),
    index("fiche_marque_id_idx").on(table.marqueId),
    index("fiche_sous_categorie_id_idx").on(table.sousCategorieId),
    index("fiche_date_publication_idx").on(table.datePublication),
    index("fiche_presente_dans_source_idx").on(table.presenteDansSource),
  ],
);
