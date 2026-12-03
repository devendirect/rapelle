import { date, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { enseigne } from "./enseigne.ts";

// Référentiels publics rechargés par `npm run referentiels` (src/referentiels/) :
// jamais modifiés à la main, entièrement remplacés à chaque chargement.

// Communes (geo.api.gouv.fr, Licence Ouverte), y compris les anciennes communes
// fusionnées (associées ou déléguées) : les numéros d'agrément anciens portent
// encore leur code.
export const commune = pgTable(
  "commune",
  {
    code: varchar("code", { length: 5 }).primaryKey(),
    nom: varchar("nom", { length: 255 }).notNull(),
    departementCode: varchar("departement_code", { length: 3 }).notNull(),
    // Commune actuelle qui l'a absorbée (null pour une commune actuelle).
    chefLieu: varchar("chef_lieu", { length: 5 }),
    // Codes postaux de la commune (une commune peut en avoir plusieurs, et l'inverse).
    codesPostaux: text("codes_postaux").array(),
    // Population municipale légale (Insee), pour les communes actuelles.
    population: integer("population"),
    longitude: doublePrecision("longitude"),
    latitude: doublePrecision("latitude"),
  },
  (table) => [
    index("commune_departement_idx").on(table.departementCode),
    index("commune_codes_postaux_idx").using("gin", table.codesPostaux),
  ],
);

// Établissements agréés connus d'Alim'confiance (résultats des contrôles
// sanitaires, DGAL, Licence Ouverte) : le numéro d'agrément y donne la raison
// sociale et l'adresse. Seuls les établissements contrôlés y figurent.
export const etablissement = pgTable("etablissement", {
  agrement: varchar("agrement", { length: 8 }).primaryKey(),
  nom: varchar("nom", { length: 255 }).notNull(),
  siret: varchar("siret", { length: 14 }),
  adresse: text("adresse"),
  codePostal: varchar("code_postal", { length: 5 }),
  communeCode: varchar("commune_code", { length: 5 }),
  communeNom: varchar("commune_nom", { length: 255 }),
  activite: text("activite"),
  longitude: doublePrecision("longitude"),
  latitude: doublePrecision("latitude"),
  chargeA: timestamp("charge_a", { withTimezone: true }).notNull().defaultNow(),
});

// Magasins des enseignes suivies (BANCO, d'après OpenStreetMap, licence ODbL) :
// sert à « près de chez moi » et au nombre de magasins par enseigne.
export const magasin = pgTable(
  "magasin",
  {
    // Identifiant OpenStreetMap (« node/123 », « way/456 »).
    osmId: varchar("osm_id", { length: 32 }).primaryKey(),
    enseigneId: integer("enseigne_id")
      .notNull()
      .references(() => enseigne.id),
    nom: varchar("nom", { length: 255 }),
    communeCode: varchar("commune_code", { length: 5 }),
    departementCode: varchar("departement_code", { length: 3 }),
    longitude: doublePrecision("longitude").notNull(),
    latitude: doublePrecision("latitude").notNull(),
  },
  (table) => [index("magasin_enseigne_idx").on(table.enseigneId), index("magasin_departement_idx").on(table.departementCode)],
);

// Alertes européennes Safety Gate (produits dangereux non alimentaires), chargées
// rapport hebdomadaire par rapport. Réutilisation autorisée en citant la source.
export const alerteEurope = pgTable(
  "alerte_europe",
  {
    // Numéro de l'alerte (« SR/03338/26 »).
    numero: varchar("numero", { length: 32 }).primaryKey(),
    publieLe: date("publie_le"),
    categorie: text("categorie"),
    produit: text("produit"),
    marque: text("marque"),
    nom: text("nom"),
    modeles: text("modeles"),
    lots: text("lots"),
    // Codes-barres valides sur 14 chiffres, comme produit_rappele.gtin_14.
    codesBarres: text("codes_barres").array(),
    risque: text("risque"),
    danger: text("danger"),
    mesures: text("mesures"),
    paysNotifiant: text("pays_notifiant"),
    paysOrigine: text("pays_origine"),
    niveau: text("niveau"),
    image: text("image"),
    lien: text("lien"),
  },
  (table) => [index("alerte_europe_codes_barres_idx").using("gin", table.codesBarres)],
);

// Rapports hebdomadaires déjà chargés : seuls les nouveaux sont téléchargés.
export const rapportSafetyGate = pgTable("rapport_safety_gate", {
  reference: varchar("reference", { length: 32 }).primaryKey(),
  chargeA: timestamp("charge_a", { withTimezone: true }).notNull().defaultNow(),
});

// Zones de production conchylicole (Sandre, d'après les arrêtés préfectoraux de
// classement, Licence Ouverte). Contour simplifié à une trentaine de mètres.
export const zoneConchylicole = pgTable("zone_conchylicole", {
  code: varchar("code", { length: 32 }).primaryKey(),
  nom: text("nom").notNull(),
  // Nom sans accents ni ponctuation, pour le retrouver dans le texte des fiches.
  nomNormalise: text("nom_normalise").notNull(),
  departement: varchar("departement", { length: 3 }),
  // Classement A, B, C ou NC par groupe : 1 gastéropodes et oursins,
  // 2 bivalves fouisseurs (palourdes, coques), 3 bivalves non fouisseurs (huîtres, moules).
  classementG1: varchar("classement_g1", { length: 8 }),
  classementG2: varchar("classement_g2", { length: 8 }),
  classementG3: varchar("classement_g3", { length: 8 }),
  arrete: text("arrete"),
  arreteUrl: text("arrete_url"),
  geometrie: jsonb("geometrie"),
});

// Produits Open Food Facts correspondant aux codes-barres de nos rappels
// (données ODbL, photos CC BY-SA : citer Open Food Facts). Information
// collaborative : ne remplace jamais la fiche officielle.
export const produitOff = pgTable("produit_off", {
  // Code-barres sur 14 chiffres, comme produit_rappele.gtin_14.
  gtin: varchar("gtin", { length: 14 }).primaryKey(),
  nom: text("nom"),
  nomGenerique: text("nom_generique"),
  marque: text("marque"),
  quantite: text("quantite"),
  image: text("image"),
  categories: text("categories").array(),
  allergenes: text("allergenes").array(),
  traces: text("traces").array(),
  ingredients: text("ingredients"),
  codesEmballeur: text("codes_emballeur").array(),
  majSource: timestamp("maj_source", { withTimezone: true }),
  chargeA: timestamp("charge_a", { withTimezone: true }).notNull().defaultNow(),
});
