// Toutes les lectures du site, en SQL paramétré. Le schéma est celui du
// pipeline (../pipeline/src/db/schema) : toute évolution de colonne s'y
// répercute ici.
import { ligne, lignes } from "./db.ts";
import { changements } from "./historique.ts";
import { motifSql, SEUIL_PAGE_PRODUIT, TYPES_PRODUITS, typeProduit, typesDeFiche, type TypeProduit } from "./produits.ts";

// ------------------------------------------------------------------ types

export type Statut = "en_cours" | "close" | "inconnu";

export interface RappelResume {
  numero: string;
  libelle: string;
  marque: string | null;
  marqueTexte: string | null;
  categorie: string;
  statut: Statut;
  publieLe: Date;
  finProcedure: string | null;
  risque: string | null;
  zone: string;
  franceEntiere: boolean;
  /** Départements cités un par un (hors ceux obtenus en développant une région). */
  departements: string[];
  /** Régions citées comme telles, ou couvertes entièrement par les départements cités. */
  regions: string[];
  limiteMin: string | null;
  limiteMax: string | null;
  modifiee: boolean;
  /** Première photo publiée avec la fiche officielle, sinon photo Open Food Facts. */
  image: string | null;
  /** Enseignes reconnues dans la liste des distributeurs (hors mentions génériques). */
  enseignes: string[];
}

export interface Filtres {
  statut: "en_cours" | "close" | "tous";
  categorie?: string | undefined;
  sousCategorie?: string | undefined;
  risque?: string | undefined;
  marque?: string | undefined;
  enseigne?: string | undefined;
  /** Numéro d'agrément sanitaire normalisé (« 29019001 »). */
  etablissement?: string | undefined;
  departement?: string | undefined;
  /** Seulement les rappels locaux ou régionaux (sans les ventes nationales), dans le département s'il est donné. */
  localSeulement?: boolean | undefined;
  periode: "7j" | "30j" | "12m" | "tout";
  /** Type de produit (lib/produits.ts), reconnu dans le libellé et les modèles. */
  produit?: string | undefined;
  q?: string | undefined;
  tri: "recent" | "limite";
  page: number;
}

export const TAILLE_PAGE = 20;

// ------------------------------------------------------------ fragments

/**
 * Régions de vente : celles citées par la fiche, ou, pour une fiche qui énumère
 * tous les départements d'une seule région, cette région.
 */
const REGIONS_ZONE = `coalesce(f.regions_vente, (SELECT array_agg(r.nom) FROM (
     SELECT r.nom FROM fiche_departement fd JOIN departement d ON d.code = fd.departement_code JOIN region r ON r.code = d.region_code
     WHERE fd.fiche_id = f.id GROUP BY r.code, r.nom
     HAVING count(*) = (SELECT count(*) FROM fiche_departement x WHERE x.fiche_id = f.id)
        AND count(*) = (SELECT count(*) FROM departement y WHERE y.region_code = r.code)
        AND count(*) > 1) r), '{}')`;

const COLONNES_RESUME = `
  f.numero_fiche AS numero, f.libelle, m.nom AS marque, f.marque_texte AS "marqueTexte",
  c.slug AS categorie, f.statut, f.date_publication AS "publieLe", f.date_fin_procedure AS "finProcedure",
  f.zone_resolution AS zone, f.vente_france_entiere AS "franceEntiere",
  coalesce((SELECT array_agg(d.nom ORDER BY d.nom) FROM fiche_departement fd JOIN departement d ON d.code = fd.departement_code
            WHERE fd.fiche_id = f.id AND NOT fd.par_region), '{}') AS departements,
  ${REGIONS_ZONE} AS regions,
  (SELECT r.libelle FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id WHERE fr.fiche_id = f.id ORDER BY r.id LIMIT 1) AS risque,
  (SELECT min(p.date_limite) FROM produit_rappele p WHERE p.fiche_id = f.id) AS "limiteMin",
  (SELECT max(coalesce(p.date_limite_fin, p.date_limite)) FROM produit_rappele p WHERE p.fiche_id = f.id) AS "limiteMax",
  EXISTS (SELECT 1 FROM evenement_fiche e WHERE e.fiche_id = f.id AND e.type = 'modification') AS modifiee,
  coalesce(f.liens_images[1], (SELECT o.image FROM produit_rappele p JOIN produit_off o ON o.gtin = p.gtin_14
                               WHERE p.fiche_id = f.id AND p.gtin_valide AND o.image IS NOT NULL LIMIT 1)) AS image,
  coalesce((SELECT array_agg(e.nom ORDER BY e.nom) FROM fiche_enseigne fe JOIN enseigne e ON e.id = fe.enseigne_id
            WHERE fe.fiche_id = f.id AND e.type = 'enseigne'), '{}') AS enseignes`;

const JOINTURES_RESUME = `
  FROM fiche f
  JOIN categorie c ON c.id = f.categorie_id
  LEFT JOIN marque m ON m.id = f.marque_id`;

// Même expression que l'index fiche_recherche_trgm_idx (migration 0008).
const TEXTE_CHERCHE = `sans_accents(coalesce(f.libelle, '') || ' ' || coalesce(f.modeles_ou_references, '') || ' ' || coalesce(f.marque_texte, ''))`;

// Texte où l'on reconnaît un type de produit : libellé et modèles, sans la marque.
const TEXTE_PRODUIT = `sans_accents(coalesce(f.libelle, '') || ' ' || coalesce(f.modeles_ou_references, ''))`;

/**
 * Condition SQL d'un type de produit ; `p` ajoute un paramètre et renvoie sa référence.
 * `texte` et `categorie` : expressions du texte cherché et du slug de catégorie.
 */
function conditionProduit(t: TypeProduit, p: (valeur: unknown) => string, texte = TEXTE_PRODUIT, categorie = "c.slug"): string {
  const regles = t.regles.map((r) => {
    const morceaux = [`${texte} ~ ${p(motifSql(r.mots))}`];
    if (r.dans) morceaux.push(`${categorie} = ANY(${p(r.dans)}::text[])`);
    if (r.hors) morceaux.push(`${categorie} <> ALL(${p(r.hors)}::text[])`);
    return `(${morceaux.join(" AND ")})`;
  });
  const sauf = t.sauf ? ` AND NOT ${texte} ~ ${p(motifSql(t.sauf))}` : "";
  return `((${regles.join(" OR ")})${sauf})`;
}

type CleFiltre = "statut" | "categorie" | "sousCategorie" | "risque";

/** Rubriques fourre-tout (« Autre risque », « Autres ») : toujours en fin de classement. */
const FOURRE_TOUT = `'autre-risque', 'autres', 'autres-moyens-de-deplacement'`;

/** Vente « régionale » : régions citées, sans être vendue partout. */
const REGIONAL = `(NOT f.vente_france_entiere AND f.regions_vente IS NOT NULL)`;
/** Vente « locale » : quelques départements, magasins ou villes, sans région citée. */
const LOCAL = `(NOT f.vente_france_entiere AND f.regions_vente IS NULL AND EXISTS (SELECT 1 FROM fiche_departement fd WHERE fd.fiche_id = f.id))`;

/** Clauses WHERE des filtres, sauf `sauf` (pour les décomptes de facettes). */
function conditions(f: Filtres, sauf?: CleFiltre): { where: string; params: unknown[] } {
  const clauses: string[] = ["f.presente_dans_source"];
  const params: unknown[] = [];
  const p = (valeur: unknown) => {
    params.push(valeur);
    return `$${params.length}`;
  };

  if (sauf !== "statut" && f.statut !== "tous") clauses.push(`f.statut = ${p(f.statut)}`);
  // Le décompte par catégorie ignore aussi la sous-catégorie : changer de
  // catégorie la remet à zéro.
  if (sauf !== "categorie" && f.categorie) clauses.push(`c.slug = ${p(f.categorie)}`);
  if (sauf !== "categorie" && sauf !== "sousCategorie" && f.sousCategorie) {
    clauses.push(`f.sous_categorie_id = (SELECT id FROM sous_categorie WHERE slug = ${p(f.sousCategorie)})`);
  }
  if (sauf !== "risque" && f.risque) {
    clauses.push(`EXISTS (SELECT 1 FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id WHERE fr.fiche_id = f.id AND r.slug = ${p(f.risque)})`);
  }
  if (f.marque) clauses.push(`m.slug = ${p(f.marque)}`);
  const type = f.produit ? typeProduit(f.produit) : undefined;
  if (type) clauses.push(conditionProduit(type, p));
  if (f.etablissement) clauses.push(`f.agrements @> ARRAY[${p(f.etablissement)}]::text[]`);
  if (f.enseigne) {
    clauses.push(`EXISTS (SELECT 1 FROM fiche_enseigne fe JOIN enseigne e ON e.id = fe.enseigne_id WHERE fe.fiche_id = f.id AND e.slug = ${p(f.enseigne)})`);
  }
  if (f.departement) {
    const local = `EXISTS (SELECT 1 FROM fiche_departement fd WHERE fd.fiche_id = f.id AND fd.departement_code = ${p(f.departement)})`;
    clauses.push(f.localSeulement ? local : `(${local} OR f.vente_france_entiere)`);
  } else if (f.localSeulement) clauses.push(`(${REGIONAL} OR ${LOCAL})`);
  const jours = { "7j": 7, "30j": 30, "12m": 365, tout: null }[f.periode];
  if (jours) clauses.push(`f.date_publication >= now() - make_interval(days => ${p(jours)})`);

  const q = f.q?.trim();
  if (q) {
    const chiffres = q.replace(/\s/g, "");
    if (/^\d{8,14}$/.test(chiffres)) {
      // Code-barres : comparé sous sa forme à 14 chiffres, ou tel qu'écrit.
      clauses.push(
        `EXISTS (SELECT 1 FROM produit_rappele pr WHERE pr.fiche_id = f.id AND (pr.gtin_14 = ${p(chiffres.padStart(14, "0"))} OR pr.gtin_brut = ${p(chiffres)}))`,
      );
    } else {
      for (const mot of q.split(/\s+/).slice(0, 6)) {
        clauses.push(`${TEXTE_CHERCHE} LIKE '%' || sans_accents(${p(mot)}) || '%'`);
      }
    }
  }
  return { where: `WHERE ${clauses.join(" AND ")}`, params };
}

// ------------------------------------------------------------ fraîcheur

export async function derniereMiseAJour(): Promise<Date | null> {
  const r = await ligne<{ termine: Date }>(
    `SELECT termine_a AS termine FROM ingestion_run WHERE statut = 'succes' ORDER BY id DESC LIMIT 1`,
  );
  return r?.termine ?? null;
}

// ------------------------------------------------------------ liste filtrée

export interface Facette {
  cle: string;
  nom: string;
  n: number;
}

export interface ResultatListe {
  rappels: RappelResume[];
  total: number;
  statuts: Record<"en_cours" | "close" | "tous", number>;
  categories: Facette[];
  sousCategories: Facette[];
  /** Risques présents dans les résultats (filtre risque exclu), les plus fréquents d'abord. */
  risques: Facette[];
}

export async function listeRappels(f: Filtres): Promise<ResultatListe> {
  const principal = conditions(f);
  const ordre =
    f.tri === "limite"
      ? `ORDER BY (SELECT min(p.date_limite) FROM produit_rappele p WHERE p.fiche_id = f.id AND p.date_limite >= current_date) ASC NULLS LAST, f.date_publication DESC`
      : `ORDER BY f.date_publication DESC`;
  const pagination = `LIMIT ${TAILLE_PAGE} OFFSET ${Math.max(0, (f.page - 1) * TAILLE_PAGE)}`;

  const parStatut = conditions(f, "statut");
  const parCategorie = conditions(f, "categorie");
  const parSousCategorie = conditions(f, "sousCategorie");
  const parRisque = conditions(f, "risque");

  const [rappels, total, statuts, categories, sousCategories, risques] = await Promise.all([
    lignes<RappelResume>(`SELECT ${COLONNES_RESUME} ${JOINTURES_RESUME} ${principal.where} ${ordre} ${pagination}`, principal.params),
    ligne<{ n: number }>(`SELECT count(*)::int AS n ${JOINTURES_RESUME} ${principal.where}`, principal.params),
    lignes<{ statut: string; n: number }>(
      `SELECT f.statut, count(*)::int AS n ${JOINTURES_RESUME} ${parStatut.where} GROUP BY 1`,
      parStatut.params,
    ),
    lignes<Facette>(
      `SELECT c.slug AS cle, c.nom, count(*)::int AS n ${JOINTURES_RESUME} ${parCategorie.where} GROUP BY 1, 2 ORDER BY c.slug IN (${FOURRE_TOUT}), 3 DESC`,
      parCategorie.params,
    ),
    f.categorie
      ? lignes<Facette>(
          `SELECT sc.slug AS cle, sc.nom, count(*)::int AS n ${JOINTURES_RESUME} JOIN sous_categorie sc ON sc.id = f.sous_categorie_id
           ${parSousCategorie.where} GROUP BY 1, 2 ORDER BY sc.slug IN (${FOURRE_TOUT}), 3 DESC`,
          parSousCategorie.params,
        )
      : Promise.resolve([]),
    lignes<Facette>(
      `SELECT r.slug AS cle, r.libelle AS nom, count(*)::int AS n ${JOINTURES_RESUME}
       JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       ${parRisque.where} GROUP BY 1, 2 ORDER BY r.slug IN (${FOURRE_TOUT}), 3 DESC, 2`,
      parRisque.params,
    ),
  ]);

  const parCle = Object.fromEntries(statuts.map((s) => [s.statut, s.n]));
  return {
    rappels,
    total: total?.n ?? 0,
    statuts: {
      en_cours: parCle["en_cours"] ?? 0,
      close: parCle["close"] ?? 0,
      tous: statuts.reduce((t, s) => t + s.n, 0),
    },
    categories,
    sousCategories,
    risques,
  };
}

// ------------------------------------------------------------ fiche

export interface Produit {
  gtin: string | null;
  gtinValide: boolean;
  gtinMagasin: boolean;
  lot: string | null;
  typeLot: string;
  lotMotifs: string[] | null;
  dateLimite: string | null;
  dateLimiteFin: string | null;
  typeDate: string | null;
  periodeDebut: string | null;
  periodeFin: string | null;
  reference: string | null;
}

export interface Fiche {
  id: number;
  numero: string;
  libelle: string;
  statut: Statut;
  publieLe: Date;
  finProcedure: string | null;
  natureJuridique: string | null;
  categorie: string;
  sousCategorie: string;
  marque: string | null;
  marqueSlug: string | null;
  marqueTexte: string | null;
  marqueEnseigne: string | null;
  modeles: string | null;
  plagesVin: string[] | null;
  motif: string | null;
  conditionnements: string | null;
  venteDebut: string | null;
  venteFin: string | null;
  conservation: string | null;
  salubrite: string | null;
  infos: string | null;
  infosPubliques: string | null;
  zoneTexte: string | null;
  zone: string;
  franceEntiere: boolean;
  /** Régions de vente (voir REGIONS_ZONE). */
  regions: string[];
  preconisations: string | null;
  descriptionRisque: string | null;
  conduites: string | null;
  contact: string | null;
  compensation: string | null;
  images: string[] | null;
  lienListeProduits: string | null;
  lienListeDistributeurs: string | null;
  lienAffichette: string;
  lienOfficiel: string;
  distributeursListeJointe: boolean;
  distributeursTexte: string | null;
  presente: boolean;
  version: number;
}

export interface FicheComplete {
  fiche: Fiche;
  produits: Produit[];
  risques: { slug: string; libelle: string; famille: string | null }[];
  enseignes: { slug: string; nom: string; type: string; pointsDeVente: string[] | null }[];
  /** Départements de vente ; `parRegion` : obtenu en développant une région citée. */
  departements: { code: string; nom: string; region: string; parRegion: boolean }[];
  evenements: { type: string; le: Date }[];
  /** Versions successives observées : date et ce qui a changé. */
  historique: { le: Date; changements: string[] }[];
  /** Établissements lus dans la marque de salubrité. */
  etablissements: EtablissementResume[];
  /** Alertes européennes (Safety Gate) qui citent un code-barres de la fiche. */
  alertesEurope: AlerteEurope[];
  /** Zones de production citées (fiches de coquillages). */
  zones: ZoneRecolte[];
  /** Produits Open Food Facts correspondant aux codes-barres de la fiche. */
  produitsOff: ProduitOff[];
}

export async function fiche(numero: string): Promise<FicheComplete | null> {
  const f = await ligne<Fiche>(
    `SELECT f.id, f.numero_fiche AS numero, f.libelle, f.statut, f.date_publication AS "publieLe",
            f.date_fin_procedure AS "finProcedure", f.nature_juridique_rappel AS "natureJuridique",
            c.slug AS categorie, sc.nom AS "sousCategorie", m.nom AS marque, m.slug AS "marqueSlug",
            f.marque_texte AS "marqueTexte", e.nom AS "marqueEnseigne", f.modeles_ou_references AS modeles,
            f.plages_vin AS "plagesVin", f.motif_rappel AS motif, f.conditionnements,
            f.date_debut_commercialisation AS "venteDebut", f.date_fin_commercialisation AS "venteFin",
            f.temperature_conservation AS conservation, f.marque_salubrite AS salubrite,
            f.informations_complementaires AS infos, f.informations_complementaires_publiques AS "infosPubliques",
            f.zone_geographique_texte AS "zoneTexte", f.zone_resolution AS zone, f.vente_france_entiere AS "franceEntiere",
            ${REGIONS_ZONE} AS regions, f.preconisations_sanitaires AS preconisations, f.description_complementaire_risque AS "descriptionRisque",
            f.conduites_a_tenir_par_le_consommateur AS conduites, f.numero_contact AS contact,
            f.modalites_de_compensation AS compensation, f.liens_images AS images,
            f.lien_liste_produits AS "lienListeProduits", f.lien_liste_distributeurs AS "lienListeDistributeurs",
            f.lien_affichette_pdf AS "lienAffichette", f.lien_fiche_rappel AS "lienOfficiel",
            f.distributeurs_liste_jointe AS "distributeursListeJointe", f.distributeurs_texte AS "distributeursTexte",
            f.presente_dans_source AS presente,
            (SELECT s.numero_version FROM fiche_snapshot s WHERE s.fiche_id = f.id ORDER BY s.id DESC LIMIT 1) AS version
     FROM fiche f
     JOIN categorie c ON c.id = f.categorie_id
     JOIN sous_categorie sc ON sc.id = f.sous_categorie_id
     LEFT JOIN marque m ON m.id = f.marque_id
     LEFT JOIN enseigne e ON e.id = m.enseigne_id
     WHERE f.numero_fiche = $1`,
    [numero],
  );
  if (!f) return null;

  const [produits, risques, enseignes, departements, evenements] = await Promise.all([
    lignes<Produit>(
      `SELECT coalesce(gtin_14, gtin_brut) AS gtin, gtin_valide AS "gtinValide", gtin_magasin AS "gtinMagasin", lot,
              type_lot AS "typeLot", lot_motifs AS "lotMotifs", date_limite AS "dateLimite", date_limite_fin AS "dateLimiteFin",
              type_date AS "typeDate", periode_debut AS "periodeDebut", periode_fin AS "periodeFin", reference
       FROM produit_rappele WHERE fiche_id = $1 ORDER BY id`,
      [f.id],
    ),
    lignes<{ slug: string; libelle: string; famille: string | null }>(
      `SELECT r.slug, r.libelle, r.famille FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id WHERE fr.fiche_id = $1 ORDER BY r.id`,
      [f.id],
    ),
    lignes<{ slug: string; nom: string; type: string; pointsDeVente: string[] | null }>(
      `SELECT e.slug, e.nom, e.type, fe.points_de_vente AS "pointsDeVente" FROM fiche_enseigne fe JOIN enseigne e ON e.id = fe.enseigne_id
       WHERE fe.fiche_id = $1 ORDER BY e.type, e.nom`,
      [f.id],
    ),
    lignes<{ code: string; nom: string; region: string; parRegion: boolean }>(
      `SELECT d.code, d.nom, r.nom AS region, fd.par_region AS "parRegion"
       FROM fiche_departement fd JOIN departement d ON d.code = fd.departement_code JOIN region r ON r.code = d.region_code
       WHERE fd.fiche_id = $1 ORDER BY d.code`,
      [f.id],
    ),
    lignes<{ type: string; le: Date }>(
      `SELECT type, survenu_a AS le FROM evenement_fiche WHERE fiche_id = $1 ORDER BY survenu_a DESC, id DESC`,
      [f.id],
    ),
  ]);
  // Les payloads ne sont lus que si la fiche a plusieurs versions conservées.
  let historique: { le: Date; changements: string[] }[] = [];
  if (evenements.some((e) => e.type === "modification")) {
    const versions = await lignes<{ le: Date; payload: Record<string, unknown> }>(
      `SELECT observe_a AS le, payload FROM fiche_snapshot WHERE fiche_id = $1 ORDER BY id`,
      [f.id],
    );
    historique = versions
      .slice(1)
      .map((v, i) => ({ le: v.le, changements: changements(versions[i]!.payload, v.payload) }))
      .reverse();
  }
  const codes = produits.filter((p) => p.gtinValide && !p.gtinMagasin && p.gtin).map((p) => p.gtin!);
  const [etablissements, alertesEurope, zones, produitsOff] = await Promise.all([
    etablissementsDe(f.id),
    alertesEuropeParCodes(codes),
    zonesDeRecolte(f.id),
    produitsOffParCodes(codes),
  ]);
  // Une alerte peut citer plusieurs codes de la fiche : on ne la garde qu'une fois.
  const alertesUniques = [...new Map(alertesEurope.map((a) => [a.numero, a])).values()];
  return { fiche: f, produits, risques, enseignes, departements, evenements, historique, etablissements, alertesEurope: alertesUniques, zones, produitsOff };
}

/** Résumés des rappels dont on connaît les numéros (une affaire), du plus récent au plus ancien. */
export async function rappelsParNumeros(numeros: string[]): Promise<RappelResume[]> {
  if (numeros.length === 0) return [];
  return lignes<RappelResume>(
    `SELECT ${COLONNES_RESUME} ${JOINTURES_RESUME}
     WHERE f.numero_fiche = ANY($1::text[]) AND f.presente_dans_source ORDER BY f.date_publication DESC, f.numero_fiche`,
    [numeros],
  );
}

// ------------------------------------------------------------ accueil

export interface Repartition {
  slug: string;
  nom: string;
  n: number;
  enCours: number;
}

/**
 * Rappels « à vérifier en priorité » : en cours, vendus partout en France (tout
 * le monde peut avoir le produit), publiés ces 7 derniers jours, pour un risque
 * grave pour la santé (bactérie, toxine, étouffement, électrocution…).
 * Les véhicules sont à part : le constructeur prévient lui-même les propriétaires.
 */
const RISQUES_GRAVES = `'listeria-monocytogenes', 'salmonella', 'escherichia-coli', 'clostridium-botulinum', 'biotoxines-marines',
  'hepatite-e', 'norovirus', 'etouffement', 'strangulation', 'choc-electrique', 'incendie', 'intoxication', 'noyade'`;
const PRIORITAIRES = `f.presente_dans_source AND f.statut = 'en_cours' AND f.vente_france_entiere
  AND c.slug <> 'automobiles-et-moyens-de-deplacement' AND f.date_publication >= now() - interval '7 days'
  AND EXISTS (SELECT 1 FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id WHERE fr.fiche_id = f.id AND r.slug IN (${RISQUES_GRAVES}))`;

export async function accueil() {
  const [prioritaires, nbPrioritaires, derniers, recents, categories, risquesAlim] = await Promise.all([
    lignes<RappelResume>(`SELECT ${COLONNES_RESUME} ${JOINTURES_RESUME} WHERE ${PRIORITAIRES} ORDER BY f.date_publication DESC LIMIT 12`),
    ligne<{ n: number }>(`SELECT count(*)::int AS n ${JOINTURES_RESUME} WHERE ${PRIORITAIRES}`),
    lignes<RappelResume>(
      `SELECT ${COLONNES_RESUME} ${JOINTURES_RESUME} WHERE f.presente_dans_source ORDER BY f.date_publication DESC LIMIT 20`,
    ),
    ligne<{ n: number; depuis: Date }>(
      `SELECT count(*)::int AS n, (now() - interval '7 days') AS depuis FROM fiche WHERE date_publication >= now() - interval '7 days'`,
    ),
    lignes<Repartition>(
      `SELECT c.slug, c.nom, count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
       FROM fiche f JOIN categorie c ON c.id = f.categorie_id
       WHERE f.date_publication >= now() - interval '30 days' GROUP BY 1, 2 ORDER BY c.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 5`,
    ),
    lignes<Repartition>(
      `SELECT r.slug, r.libelle AS nom, count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
       FROM fiche f JOIN categorie c ON c.id = f.categorie_id
       JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       WHERE c.slug = 'alimentation' AND f.date_publication >= now() - interval '30 days'
       GROUP BY 1, 2 ORDER BY r.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 5`,
    ),
  ]);
  const [seriesCat, seriesRisque] = await Promise.all([
    seriesTrenteJours(`JOIN categorie x ON x.id = f.categorie_id`, "TRUE"),
    seriesTrenteJours(
      `JOIN categorie c ON c.id = f.categorie_id JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque x ON x.id = fr.risque_id`,
      `c.slug = 'alimentation'`,
    ),
  ]);
  const vide = () => Array<number>(12).fill(0);
  return {
    prioritaires,
    nbPrioritaires: nbPrioritaires?.n ?? 0,
    derniers,
    recents: recents?.n ?? 0,
    depuis: recents?.depuis ?? new Date(),
    categories: categories.map((c) => ({ ...c, serie: seriesCat.get(c.slug) ?? vide() })),
    risquesAlim: risquesAlim.map((r) => ({ ...r, serie: seriesRisque.get(r.slug) ?? vide() })),
  };
}

/**
 * Nombre de rappels par période de 30 jours, sur les 12 dernières (la plus
 * récente en dernier, égale au décompte « sur 30 jours »), par slug de `x`.
 */
async function seriesTrenteJours(jointure: string, condition: string): Promise<Map<string, number[]>> {
  const rangs = await lignes<{ slug: string; k: number; n: number }>(
    `SELECT x.slug, floor(extract(epoch FROM now() - f.date_publication) / 2592000)::int AS k, count(*)::int AS n
     FROM fiche f ${jointure}
     WHERE ${condition} AND f.date_publication >= now() - interval '360 days'
     GROUP BY 1, 2`,
  );
  const series = new Map<string, number[]>();
  for (const { slug, k, n } of rangs) {
    if (k < 0 || k > 11) continue;
    const serie = series.get(slug) ?? Array<number>(12).fill(0);
    serie[11 - k]! += n;
    series.set(slug, serie);
  }
  return series;
}

// ------------------------------------------------------------ listes de référence (12 mois)

const DOUZE_MOIS = `f.date_publication >= now() - interval '12 months'`;

export async function categories(): Promise<Repartition[]> {
  return lignes<Repartition>(
    `SELECT c.slug, c.nom, count(f.id)::int AS n, count(f.id) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
     FROM categorie c LEFT JOIN fiche f ON f.categorie_id = c.id AND ${DOUZE_MOIS}
     GROUP BY 1, 2 ORDER BY c.slug IN (${FOURRE_TOUT}), 3 DESC`,
  );
}

export async function sousCategories(categorie: string): Promise<Repartition[]> {
  return lignes<Repartition>(
    `SELECT sc.slug, sc.nom, count(f.id)::int AS n, count(f.id) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
     FROM sous_categorie sc JOIN categorie c ON c.id = sc.categorie_id
     JOIN fiche f ON f.sous_categorie_id = sc.id AND ${DOUZE_MOIS}
     WHERE c.slug = $1 GROUP BY 1, 2 ORDER BY sc.slug IN (${FOURRE_TOUT}), 3 DESC`,
    [categorie],
  );
}

/** Risques les plus fréquents parmi les rappels d'une catégorie (12 mois). */
export async function risquesDeCategorie(categorie: string): Promise<Repartition[]> {
  return lignes<Repartition>(
    `SELECT r.slug, r.libelle AS nom, count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
     FROM fiche f JOIN categorie c ON c.id = f.categorie_id
     JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
     WHERE c.slug = $1 AND ${DOUZE_MOIS} GROUP BY 1, 2 ORDER BY r.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 5`,
    [categorie],
  );
}

export interface RisqueResume extends Repartition {
  famille: string | null;
  categoriePrincipale: string | null;
}

export async function risques(): Promise<RisqueResume[]> {
  return lignes<RisqueResume>(
    `SELECT r.slug, r.libelle AS nom, r.famille, count(*)::int AS n,
            count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours",
            mode() WITHIN GROUP (ORDER BY c.slug) AS "categoriePrincipale"
     FROM risque r JOIN fiche_risque fr ON fr.risque_id = r.id JOIN fiche f ON f.id = fr.fiche_id AND ${DOUZE_MOIS}
     JOIN categorie c ON c.id = f.categorie_id
     GROUP BY 1, 2, 3 ORDER BY 4 DESC`,
  );
}

export async function risque(slug: string) {
  const r = await ligne<{ slug: string; nom: string; famille: string | null }>(
    `SELECT slug, libelle AS nom, famille FROM risque WHERE slug = $1`,
    [slug],
  );
  if (!r) return null;
  const [chiffres, parMois, produits] = await Promise.all([
    ligne<{ n: number; enCours: number; enCoursTotal: number; depuis2021: number }>(
      `SELECT count(*) FILTER (WHERE ${DOUZE_MOIS})::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours' AND ${DOUZE_MOIS})::int AS "enCours",
              count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCoursTotal", count(*)::int AS depuis2021
       FROM fiche f JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       WHERE r.slug = $1`,
      [slug],
    ),
    parMoisDe(`JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id`, `r.slug = $1`, [slug]),
    lignes<Repartition>(
      `SELECT sc.slug, sc.nom, count(*)::int AS n, 0 AS "enCours"
       FROM fiche f JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       JOIN sous_categorie sc ON sc.id = f.sous_categorie_id
       -- Sur 12 mois, comme les autres chiffres ; depuis 2021 pour un risque rare.
       WHERE r.slug = $1 AND (${DOUZE_MOIS} OR NOT EXISTS (
         SELECT 1 FROM fiche f2 JOIN fiche_risque fr2 ON fr2.fiche_id = f2.id
         WHERE fr2.risque_id = r.id AND f2.date_publication >= now() - interval '12 months'))
       GROUP BY 1, 2 ORDER BY sc.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 4`,
      [slug],
    ),
  ]);
  return { ...r, n: chiffres?.n ?? 0, enCours: chiffres?.enCours ?? 0, enCoursTotal: chiffres?.enCoursTotal ?? 0, depuis2021: chiffres?.depuis2021 ?? 0, parMois, produits };
}

/** Rappels par mois d'une catégorie, sur 12 mois. */
export async function parMoisCategorie(slug: string) {
  return parMoisDe(`JOIN categorie c ON c.id = f.categorie_id`, `c.slug = $1`, [slug]);
}

/** Nombre de rappels par mois sur les 12 derniers mois, mois en cours compris. */
async function parMoisDe(jointure: string, condition: string, params: unknown[]): Promise<{ mois: string; n: number }[]> {
  return lignes<{ mois: string; n: number }>(
    `SELECT to_char(m, 'YYYY-MM') AS mois, count(f.id)::int AS n
     FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
     LEFT JOIN (SELECT f.id, f.date_publication FROM fiche f ${jointure} WHERE ${condition}) f
       ON date_trunc('month', f.date_publication) = m
     GROUP BY 1 ORDER BY 1`,
    params,
  );
}

/** Marques (curées) rappelées ces 30 derniers jours, la plus récente d'abord. */
export async function marquesRecentes() {
  return lignes<{ slug: string; nom: string; n: number; dernier: Date }>(
    `SELECT m.slug, m.nom, count(*)::int AS n, max(f.date_publication) AS dernier
     FROM marque m JOIN fiche f ON f.marque_id = m.id
     WHERE f.date_publication >= now() - interval '30 days'
     GROUP BY m.slug, m.nom ORDER BY max(f.date_publication) DESC LIMIT 24`,
  );
}

export async function marquesParLettre(lettre: string) {
  return lignes<{ slug: string; nom: string; n: number; enCours: number; distributeur: string | null }>(
    `SELECT m.slug, m.nom, count(f.id)::int AS n, count(f.id) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours",
            e.nom AS distributeur
     FROM marque m LEFT JOIN fiche f ON f.marque_id = m.id LEFT JOIN enseigne e ON e.id = m.enseigne_id
     WHERE upper(left(sans_accents(m.nom), 1)) = $1
     GROUP BY m.slug, m.nom, e.nom HAVING count(f.id) > 0 ORDER BY sans_accents(m.nom)`,
    [lettre],
  );
}

/**
 * Marques citées dans au moins deux rappels sans être encore rattachées à une
 * marque curée : le lien mène à la recherche sur ce nom.
 */
export async function marquesNonCurees(lettre: string) {
  return lignes<{ nom: string; n: number; enCours: number }>(
    `SELECT min(f.marque_texte) AS nom, count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
     FROM fiche f
     WHERE f.marque_id IS NULL AND f.presente_dans_source AND f.marque_texte IS NOT NULL
       AND length(f.marque_texte) BETWEEN 2 AND 40
       AND upper(left(sans_accents(f.marque_texte), 1)) = $1
       AND sans_accents(lower(f.marque_texte)) !~ '^(sans marque|absence|aucune|non |pas de|marque|-|/|[.])'
     GROUP BY sans_accents(lower(trim(f.marque_texte))) HAVING count(*) >= 2
     ORDER BY 1`,
    [lettre],
  );
}

// ------------------------------------------------------------ code-barres

export interface RappelDuCode {
  code: string;
  numero: string;
  libelle: string;
  marque: string | null;
  marqueTexte: string | null;
  statut: Statut;
  publieLe: string;
  image: string | null;
  /** Lots concernés pour ce code-barres (vide : la fiche n'en précise pas). */
  lots: string[];
  /** Dates limites concernées, au format JJ/MM/AAAA. */
  dates: string[];
}

/** Code-barres saisi ou scanné (8, 12, 13 ou 14 chiffres) → forme GTIN-14 de la base. */
export function versGtin14(code: string): string | null {
  const c = code.replace(/\D/g, "");
  // « 0000000000000 » a une clé valide : certaines fiches l'emploient comme valeur bidon.
  return [8, 12, 13, 14].includes(c.length) && !/^0+$/.test(c) ? c.padStart(14, "0") : null;
}

/** Rappels publiés pour chacun des codes-barres (rappels les plus récents d'abord). */
export async function rappelsParCodes(codes: string[]): Promise<RappelDuCode[]> {
  const gtins = [...new Set(codes.map(versGtin14).filter((c): c is string => c !== null))];
  if (gtins.length === 0) return [];
  return lignes<RappelDuCode>(
    `SELECT ltrim(p.gtin_14, '0') AS code, f.numero_fiche AS numero, f.libelle, m.nom AS marque, f.marque_texte AS "marqueTexte",
            f.statut, to_char(f.date_publication, 'YYYY-MM-DD') AS "publieLe", f.liens_images[1] AS image,
            coalesce(array_agg(DISTINCT p.lot) FILTER (WHERE p.lot IS NOT NULL), '{}') AS lots,
            coalesce(array_agg(DISTINCT to_char(p.date_limite, 'DD/MM/YYYY')) FILTER (WHERE p.date_limite IS NOT NULL), '{}') AS dates
     FROM produit_rappele p JOIN fiche f ON f.id = p.fiche_id LEFT JOIN marque m ON m.id = f.marque_id
     WHERE p.gtin_14 = ANY($1::char(14)[]) AND p.gtin_14 !~ '^0+$' AND p.gtin_valide AND NOT p.gtin_magasin AND f.presente_dans_source
     GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, f.date_publication ORDER BY f.date_publication DESC`,
    [gtins],
  );
}

// ------------------------------------------------------------ près de chez moi

export interface CommuneTrouvee {
  code: string;
  nom: string;
  departement: string;
  longitude: number;
  latitude: number;
  codesPostaux: string[];
}

const COLONNES_COMMUNE = `c.code, c.nom, c.departement_code AS departement, c.longitude, c.latitude, coalesce(c.codes_postaux, '{}') AS "codesPostaux"`;

/** Communes actuelles correspondant à un code postal, un code Insee ou un nom (exact d'abord, puis début du nom). */
export async function chercherCommunes(recherche: string): Promise<CommuneTrouvee[]> {
  const q = recherche.trim();
  if (/^\d{5}$|^2[AB]\d{3}$/i.test(q)) {
    // Code postal d'abord : « 33400 » est le code postal de Talence mais le code Insee de Saint-Ferme.
    const parCodePostal = await lignes<CommuneTrouvee>(
      `SELECT ${COLONNES_COMMUNE} FROM commune c
       WHERE c.chef_lieu IS NULL AND c.longitude IS NOT NULL AND c.codes_postaux @> ARRAY[$1] ORDER BY c.nom LIMIT 20`,
      [q],
    );
    if (parCodePostal.length > 0) return parCodePostal;
    return lignes<CommuneTrouvee>(
      `SELECT ${COLONNES_COMMUNE} FROM commune c WHERE c.chef_lieu IS NULL AND c.longitude IS NOT NULL AND c.code = upper($1)`,
      [q],
    );
  }
  if (q.length < 2) return [];
  return lignes<CommuneTrouvee>(
    `SELECT ${COLONNES_COMMUNE} FROM commune c
     WHERE c.chef_lieu IS NULL AND c.longitude IS NOT NULL
       AND regexp_replace(lower(sans_accents(c.nom)), '[^a-z0-9]+', ' ', 'g') LIKE regexp_replace(lower(sans_accents($1)), '[^a-z0-9]+', ' ', 'g') || '%'
     ORDER BY regexp_replace(lower(sans_accents(c.nom)), '[^a-z0-9]+', ' ', 'g') = regexp_replace(lower(sans_accents($1)), '[^a-z0-9]+', ' ', 'g') DESC,
              length(c.nom), c.nom
     LIMIT 12`,
    [q],
  );
}

export async function communeParCode(code: string): Promise<CommuneTrouvee | null> {
  return (await ligne<CommuneTrouvee>(`SELECT ${COLONNES_COMMUNE} FROM commune c WHERE c.code = $1 AND c.longitude IS NOT NULL`, [code])) ?? null;
}

/** Commune actuelle la plus proche d'un point (pour nommer une position). */
export async function communeProche(longitude: number, latitude: number): Promise<CommuneTrouvee | null> {
  const c = await ligne<CommuneTrouvee>(
    `SELECT ${COLONNES_COMMUNE} FROM commune c
     WHERE c.chef_lieu IS NULL AND c.latitude BETWEEN $2 - 0.3 AND $2 + 0.3 AND c.longitude BETWEEN $1 - 0.4 AND $1 + 0.4
     ORDER BY (c.latitude - $2) ^ 2 + ((c.longitude - $1) * cos(radians($2))) ^ 2 LIMIT 1`,
    [longitude, latitude],
  );
  return c ?? null;
}

export interface MagasinProche {
  enseigneSlug: string;
  enseigneNom: string;
  nom: string | null;
  commune: string | null;
  /** Distance à vol d'oiseau, en kilomètres. */
  distance: number;
}

/** Magasins des enseignes suivies à moins de `rayon` km, du plus proche au plus lointain. */
export async function magasinsProches(longitude: number, latitude: number, rayon: number): Promise<MagasinProche[]> {
  return lignes<MagasinProche>(
    `SELECT * FROM (
       SELECT e.slug AS "enseigneSlug", e.nom AS "enseigneNom", m.nom, c.nom AS commune,
              round((111.32 * sqrt((m.latitude - $2) ^ 2 + ((m.longitude - $1) * cos(radians($2))) ^ 2))::numeric, 1)::float AS distance
       FROM magasin m JOIN enseigne e ON e.id = m.enseigne_id LEFT JOIN commune c ON c.code = m.commune_code
       WHERE m.latitude BETWEEN $2 - $3 / 111.0 AND $2 + $3 / 111.0
         AND m.longitude BETWEEN $1 - $3 / (111.0 * cos(radians($2))) AND $1 + $3 / (111.0 * cos(radians($2)))
     ) x WHERE distance <= $3 ORDER BY distance LIMIT 60`,
    [longitude, latitude, rayon],
  );
}

/**
 * Rappels en cours qui concernent ces enseignes dans ce département : vendus partout
 * en France ou dans le département. Et, à part, les rappels limités au département
 * sans aucune de ces enseignes (magasin non précisé ou autre enseigne).
 */
export async function rappelsPresDeChezMoi(enseignes: string[], departement: string, choisie?: string) {
  const dansLeDepartement = `EXISTS (SELECT 1 FROM fiche_departement fd WHERE fd.fiche_id = f.id AND fd.departement_code = $2)`;
  const chezCesEnseignes = `EXISTS (SELECT 1 FROM fiche_enseigne fe JOIN enseigne e ON e.id = fe.enseigne_id WHERE fe.fiche_id = f.id AND e.slug = ANY($1))`;
  // La liste ne garde que l'enseigne choisie ; les décomptes portent sur toutes.
  const retenues = choisie && enseignes.includes(choisie) ? [choisie] : enseignes;
  const [magasins, locaux, totaux, parEnseigne] = await Promise.all([
    lignes<RappelResume>(
      // Les rappels limités au département d'abord : ce sont les plus propres à vos magasins.
      `SELECT ${COLONNES_RESUME} ${JOINTURES_RESUME}
       WHERE f.presente_dans_source AND f.statut = 'en_cours' AND ${chezCesEnseignes} AND (f.vente_france_entiere OR ${dansLeDepartement})
       ORDER BY f.vente_france_entiere, f.date_publication DESC LIMIT 60`,
      [retenues, departement],
    ),
    lignes<RappelResume>(
      `SELECT ${COLONNES_RESUME} ${JOINTURES_RESUME}
       WHERE f.presente_dans_source AND f.statut = 'en_cours' AND NOT f.vente_france_entiere AND ${dansLeDepartement} AND NOT ${chezCesEnseignes}
       ORDER BY f.date_publication DESC LIMIT 30`,
      [enseignes, departement],
    ),
    ligne<{ magasins: number; magasinsLocaux: number; locaux: number }>(
      `SELECT count(*) FILTER (WHERE ${chezCesEnseignes} AND (f.vente_france_entiere OR ${dansLeDepartement}))::int AS magasins,
              count(*) FILTER (WHERE ${chezCesEnseignes} AND NOT f.vente_france_entiere AND ${dansLeDepartement})::int AS "magasinsLocaux",
              count(*) FILTER (WHERE NOT f.vente_france_entiere AND ${dansLeDepartement} AND NOT ${chezCesEnseignes})::int AS locaux
       FROM fiche f WHERE f.presente_dans_source AND f.statut = 'en_cours'`,
      [retenues, departement],
    ),
    lignes<{ slug: string; n: number }>(
      `SELECT e.slug, count(*)::int AS n
       FROM fiche f JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id
       WHERE f.presente_dans_source AND f.statut = 'en_cours' AND e.slug = ANY($1) AND (f.vente_france_entiere OR ${dansLeDepartement})
       GROUP BY 1`,
      [enseignes, departement],
    ),
  ]);
  return {
    magasins,
    locaux,
    totalMagasins: totaux?.magasins ?? 0,
    totalMagasinsLocaux: totaux?.magasinsLocaux ?? 0,
    totalLocaux: totaux?.locaux ?? 0,
    parEnseigne: new Map(parEnseigne.map((x) => [x.slug, x.n])),
    choisie: retenues.length === 1 && choisie ? choisie : null,
  };
}

// ------------------------------------------------------------ Open Food Facts

export interface ProduitOff {
  /** Code-barres sans les zéros de tête. */
  code: string;
  nom: string | null;
  marque: string | null;
  quantite: string | null;
  image: string | null;
  allergenes: string[];
  traces: string[];
}

/** Produits Open Food Facts (information collaborative) pour ces codes-barres. */
export async function produitsOffParCodes(codes: string[]): Promise<ProduitOff[]> {
  const gtins = [...new Set(codes.map(versGtin14).filter((c): c is string => c !== null))];
  if (gtins.length === 0) return [];
  return lignes<ProduitOff>(
    `SELECT ltrim(gtin, '0') AS code, nom, marque, quantite, image, coalesce(allergenes, '{}') AS allergenes, coalesce(traces, '{}') AS traces
     FROM produit_off WHERE gtin = ANY($1::text[]) AND (nom IS NOT NULL OR image IS NOT NULL)`,
    [gtins],
  );
}

// ------------------------------------------------------------ zones conchylicoles

export interface ZoneRecolte {
  code: string;
  nom: string;
  departement: string | null;
  departementNom: string | null;
  classementG1: string | null;
  classementG2: string | null;
  classementG3: string | null;
  arrete: string | null;
  arreteUrl: string | null;
  geometrie: unknown;
}

/** Fiche de coquillages : mots qui le signalent dans le libellé ou les références. */
const COQUILLAGES = `(huitre|moule|coquillage|palourde|\\mcoques?\\M|telline|praire|oursin|amande|bulot|petoncle|couteau|vernis|clovisse)`;

/**
 * Zones de production citées par une fiche de coquillages, par leur code
 * (« anse de Carteau (13.06.01) ») ou par leur nom (« Île Dumet »).
 */
export async function zonesDeRecolte(ficheId: number): Promise<ZoneRecolte[]> {
  return lignes<ZoneRecolte>(
    `WITH f AS (
       SELECT lower(sans_accents(concat_ws(' ', libelle, modeles_ou_references, zone_geographique_texte, informations_complementaires,
                                           marque_texte, motif_rappel))) AS brut
       FROM fiche WHERE id = $1
     ), t AS (
       SELECT brut, ' ' || regexp_replace(brut, '[^a-z0-9]+', ' ', 'g') || ' ' AS mots FROM f
       WHERE regexp_replace(brut, '[^a-z ]+', ' ', 'g') ~ '${COQUILLAGES}'
     )
     SELECT z.code, z.nom, z.departement, d.nom AS "departementNom", z.classement_g1 AS "classementG1", z.classement_g2 AS "classementG2",
            z.classement_g3 AS "classementG3", z.arrete, z.arrete_url AS "arreteUrl", z.geometrie
     FROM zone_conchylicole z CROSS JOIN t LEFT JOIN departement d ON d.code = z.departement
     WHERE t.brut ~ ('(^|[^0-9.])' || replace(lower(z.code), '.', '\\.') || '([^0-9.]|$)')
        OR (length(z.nom_normalise) >= 9 AND t.mots LIKE '% ' || z.nom_normalise || ' %')
     ORDER BY length(z.code) DESC LIMIT 3`,
    [ficheId],
  );
}

// ------------------------------------------------------------ alertes européennes

export interface AlerteEurope {
  /** Code-barres concerné, sans les zéros de tête (comme RappelDuCode.code). */
  code: string;
  numero: string;
  publieLe: string | null;
  categorie: string | null;
  produit: string | null;
  marque: string | null;
  nom: string | null;
  risque: string | null;
  paysNotifiant: string | null;
  niveau: string | null;
  lien: string | null;
}

/** Alertes Safety Gate (Union européenne) qui citent ces codes-barres, les plus récentes d'abord. */
export async function alertesEuropeParCodes(codes: string[]): Promise<AlerteEurope[]> {
  const gtins = [...new Set(codes.map(versGtin14).filter((c): c is string => c !== null))];
  if (gtins.length === 0) return [];
  return lignes<AlerteEurope>(
    `SELECT ltrim(g, '0') AS code, a.numero, to_char(a.publie_le, 'YYYY-MM-DD') AS "publieLe", a.categorie, a.produit, a.marque, a.nom,
            a.risque, a.pays_notifiant AS "paysNotifiant", a.niveau, a.lien
     FROM alerte_europe a, unnest(a.codes_barres) g
     WHERE a.codes_barres && $1::text[] AND g = ANY($1::text[])
     ORDER BY a.publie_le DESC NULLS LAST LIMIT 50`,
    [gtins],
  );
}

// ------------------------------------------------------------ carte

export interface DepartementCarte {
  code: string;
  nom: string;
  /** Adresse de la page du département (/departements/<slug>). */
  slug: string;
  /** Rappels en cours limités à quelques départements, dont celui-ci. */
  locaux: number;
  /** Rappels en cours vendus dans toute la région du département. */
  regionaux: number;
  /** Population municipale légale (Insee). */
  population: number;
  /** Les trois derniers rappels en cours limités au département ou à sa région. */
  derniers: { numero: string; libelle: string; publie: string }[];
}

/** Rappels en cours limités à chaque département ou à sa région, et rappels nationaux en cours. */
export async function carteDepartements(): Promise<{ departements: DepartementCarte[]; nationaux: number }> {
  const [departements, nationaux] = await Promise.all([
    lignes<DepartementCarte>(
      `SELECT d.code, d.nom, d.slug,
              count(f.id) FILTER (WHERE f.regions_vente IS NULL AND NOT fd.par_region)::int AS locaux,
              count(f.id) FILTER (WHERE f.regions_vente IS NOT NULL)::int AS regionaux,
              coalesce((SELECT sum(c.population) FROM commune c WHERE c.departement_code = d.code), 0)::int AS population,
              coalesce((SELECT json_agg(x) FROM (
                SELECT f2.numero_fiche AS numero, f2.libelle, to_char(f2.date_publication, 'YYYY-MM-DD') AS publie
                FROM fiche_departement fd2 JOIN fiche f2 ON f2.id = fd2.fiche_id
                WHERE fd2.departement_code = d.code AND f2.presente_dans_source AND f2.statut = 'en_cours' AND NOT f2.vente_france_entiere
                ORDER BY f2.date_publication DESC LIMIT 3) x), '[]') AS derniers
       FROM departement d
       LEFT JOIN fiche_departement fd ON fd.departement_code = d.code
       LEFT JOIN fiche f ON f.id = fd.fiche_id AND f.presente_dans_source AND f.statut = 'en_cours' AND NOT f.vente_france_entiere
       GROUP BY 1, 2, 3 ORDER BY 1`,
    ),
    ligne<{ n: number }>(`SELECT count(*)::int AS n FROM fiche WHERE presente_dans_source AND statut = 'en_cours' AND vente_france_entiere`),
  ]);
  return { departements, nationaux: nationaux?.n ?? 0 };
}

// ------------------------------------------------------------ établissements

export interface EtablissementResume {
  agrement: string;
  /** Raison sociale, si l'établissement figure dans Alim'confiance. */
  nom: string | null;
  commune: string | null;
  departement: string;
  /** Nombre de rappels publiés qui citent cet établissement. */
  n: number;
}

/** Établissement et commune derrière chaque numéro d'agrément d'une fiche. */
async function etablissementsDe(ficheId: number): Promise<EtablissementResume[]> {
  return lignes<EtablissementResume>(
    `SELECT a AS agrement, e.nom, coalesce(e.commune_nom, c.nom) AS commune,
            coalesce(c.departement_code, CASE WHEN a LIKE '97%' THEN left(a, 3) ELSE left(a, 2) END) AS departement,
            (SELECT count(*)::int FROM fiche x WHERE x.agrements @> ARRAY[a] AND x.presente_dans_source) AS n
     FROM fiche f, unnest(f.agrements) a
     LEFT JOIN etablissement e ON e.agrement = a
     LEFT JOIN commune c ON c.code = left(a, 5)
     WHERE f.id = $1 ORDER BY a`,
    [ficheId],
  );
}

export async function etablissement(agrement: string) {
  const e = await ligne<{
    agrement: string;
    nom: string | null;
    adresse: string | null;
    codePostal: string | null;
    commune: string | null;
    departement: string;
    activite: string | null;
  }>(
    `SELECT $1::text AS agrement, e.nom, e.adresse, e.code_postal AS "codePostal", coalesce(e.commune_nom, c.nom) AS commune,
            coalesce(c.departement_code, CASE WHEN $1 LIKE '97%' THEN left($1, 3) ELSE left($1, 2) END) AS departement,
            e.activite
     FROM (SELECT 1) x LEFT JOIN etablissement e ON e.agrement = $1 LEFT JOIN commune c ON c.code = left($1, 5)`,
    [agrement],
  );
  const chiffres = await ligne<{ n: number; enCours: number; depuis: string | null; dernier: Date | null }>(
    `SELECT count(*)::int AS n, count(*) FILTER (WHERE statut = 'en_cours')::int AS "enCours", to_char(min(date_publication), 'YYYY') AS depuis,
            max(date_publication) AS dernier
     FROM fiche WHERE agrements @> ARRAY[$1]::text[] AND presente_dans_source`,
    [agrement],
  );
  if (!e || !chiffres || chiffres.n === 0) return null;
  const departement = await ligne<{ nom: string }>(`SELECT nom FROM departement WHERE code = $1`, [e.departement]);
  const produits = await lignes<Repartition>(
    `SELECT sc.slug, sc.nom, count(*)::int AS n, 0 AS "enCours"
     FROM fiche f JOIN sous_categorie sc ON sc.id = f.sous_categorie_id
     WHERE f.agrements @> ARRAY[$1]::text[] AND f.presente_dans_source
     GROUP BY 1, 2 ORDER BY sc.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 4`,
    [agrement],
  );
  const risques = await lignes<Repartition>(
    `SELECT r.slug, r.libelle AS nom, count(*)::int AS n, 0 AS "enCours"
     FROM fiche f JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
     WHERE f.agrements @> ARRAY[$1]::text[] AND f.presente_dans_source
     GROUP BY 1, 2 ORDER BY r.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 3`,
    [agrement],
  );
  return { ...e, departementNom: departement?.nom ?? null, ...chiffres, produits, risques };
}

export async function marque(slug: string) {
  const m = await ligne<{ slug: string; nom: string; distributeur: string | null; distributeurSlug: string | null }>(
    `SELECT m.slug, m.nom, e.nom AS distributeur, e.slug AS "distributeurSlug"
     FROM marque m LEFT JOIN enseigne e ON e.id = m.enseigne_id WHERE m.slug = $1`,
    [slug],
  );
  if (!m) return null;
  const [chiffres, parAnnee, produits, risques] = await Promise.all([
    ligne<{ n: number; enCours: number; depuis: string | null; dernier: Date | null }>(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours",
              to_char(min(f.date_publication), 'YYYY') AS depuis, max(f.date_publication) AS dernier
       FROM fiche f JOIN marque m ON m.id = f.marque_id WHERE m.slug = $1`,
      [slug],
    ),
    lignes<{ annee: string; n: number }>(
      // Toutes les années depuis le premier rappel, y compris celles sans rappel.
      `WITH r AS (SELECT f.date_publication AS d FROM fiche f JOIN marque m ON m.id = f.marque_id WHERE m.slug = $1)
       SELECT a::text AS annee, (SELECT count(*) FROM r WHERE extract(year FROM r.d) = a)::int AS n
       FROM generate_series((SELECT extract(year FROM min(d))::int FROM r), extract(year FROM now())::int) a ORDER BY 1`,
      [slug],
    ),
    lignes<Repartition>(
      `SELECT sc.slug, sc.nom, count(*)::int AS n, 0 AS "enCours"
       FROM fiche f JOIN marque m ON m.id = f.marque_id JOIN sous_categorie sc ON sc.id = f.sous_categorie_id
       WHERE m.slug = $1 GROUP BY 1, 2 ORDER BY sc.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 4`,
      [slug],
    ),
    lignes<Repartition>(
      `SELECT r.slug, r.libelle AS nom, count(*)::int AS n, 0 AS "enCours"
       FROM fiche f JOIN marque m ON m.id = f.marque_id JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       WHERE m.slug = $1 GROUP BY 1, 2 ORDER BY r.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 3`,
      [slug],
    ),
  ]);
  return { ...m, n: chiffres?.n ?? 0, enCours: chiffres?.enCours ?? 0, depuis: chiffres?.depuis ?? null, dernier: chiffres?.dernier ?? null, parAnnee, produits, risques };
}

export interface EnseigneResume {
  slug: string;
  nom: string;
  n: number;
  nationaux: number;
  regionaux: number;
  locaux: number;
  enCours: number;
}

const DECOMPTE_PORTEE = `count(*)::int AS n,
            count(*) FILTER (WHERE f.vente_france_entiere)::int AS nationaux,
            count(*) FILTER (WHERE ${REGIONAL})::int AS regionaux,
            count(*) FILTER (WHERE ${LOCAL})::int AS locaux,
            count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"`;

export async function enseignes(): Promise<EnseigneResume[]> {
  return lignes<EnseigneResume>(
    `SELECT e.slug, e.nom, ${DECOMPTE_PORTEE}
     FROM enseigne e JOIN fiche_enseigne fe ON fe.enseigne_id = e.id JOIN fiche f ON f.id = fe.fiche_id AND ${DOUZE_MOIS}
     WHERE e.type = 'enseigne'
     GROUP BY 1, 2 HAVING count(*) >= 5 ORDER BY sans_accents(e.nom)`,
  );
}

export async function enseigne(slug: string) {
  const e = await ligne<{ slug: string; nom: string }>(`SELECT slug, nom FROM enseigne WHERE slug = $1 AND type = 'enseigne'`, [slug]);
  if (!e) return null;
  const [chiffres, parMois, risquesPrincipaux, departements] = await Promise.all([
    ligne<EnseigneResume>(
      `SELECT ${DECOMPTE_PORTEE}
       FROM fiche f JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id
       WHERE e.slug = $1 AND ${DOUZE_MOIS}`,
      [slug],
    ),
    parMoisDe(`JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id`, `e.slug = $1`, [slug]),
    // Avec, pour chaque risque, sa part parmi les rappels de toutes les
    // enseignes (même période) : ce qui distingue l'enseigne de la moyenne.
    lignes<Repartition & { reference: number }>(
      `WITH toutes AS (
         SELECT DISTINCT f.id FROM fiche f JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id
         WHERE e.type = 'enseigne' AND ${DOUZE_MOIS})
       SELECT r.slug, r.libelle AS nom, count(*)::int AS n, 0 AS "enCours",
              (SELECT count(*) * 100.0 / greatest(1, (SELECT count(*) FROM toutes))
               FROM toutes t JOIN fiche_risque fr2 ON fr2.fiche_id = t.id WHERE fr2.risque_id = r.id)::float AS reference
       FROM fiche f JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id
       JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       WHERE e.slug = $1 AND ${DOUZE_MOIS} GROUP BY r.id, 1, 2 ORDER BY r.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 3`,
      [slug],
    ),
    lignes<{ code: string; nom: string; locaux: number; regionaux: number }>(
      `SELECT d.code, d.nom,
              count(x.fiche_id) FILTER (WHERE NOT x.par_region AND x.regions_vente IS NULL)::int AS locaux,
              count(x.fiche_id) FILTER (WHERE x.par_region OR x.regions_vente IS NOT NULL)::int AS regionaux
       FROM departement d LEFT JOIN (
         SELECT fd.departement_code, fd.fiche_id, fd.par_region, f.regions_vente
         FROM fiche f JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id
         JOIN fiche_departement fd ON fd.fiche_id = f.id
         WHERE e.slug = $1 AND ${DOUZE_MOIS} AND NOT f.vente_france_entiere
       ) x ON x.departement_code = d.code
       GROUP BY 1, 2 ORDER BY (d.code ~ '^9[78]'), d.code`,
      [slug],
    ),
  ]);
  // Magasins connus (BANCO, d'après OpenStreetMap) : en France et par département.
  const magasins = await lignes<{ departement: string | null; n: number }>(
    `SELECT m.departement_code AS departement, count(*)::int AS n FROM magasin m JOIN enseigne e ON e.id = m.enseigne_id
     WHERE e.slug = $1 GROUP BY 1`,
    [slug],
  );
  const magasinsParDepartement = new Map(magasins.filter((m) => m.departement).map((m) => [m.departement!, m.n]));
  const magasinsTotal = magasins.reduce((t, m) => t + m.n, 0);
  return { ...e, chiffres, parMois, risquesPrincipaux, departements, magasinsTotal, magasinsParDepartement };
}

export async function departements(): Promise<{ code: string; nom: string }[]> {
  return lignes(`SELECT code, nom FROM departement ORDER BY (code ~ '^9[78]'), code`);
}

// ------------------------------------------------------------ types de produits

export interface ChiffresProduit {
  slug: string;
  n: number;
  enCours: number;
  dernier: Date | null;
}

// Les chiffres de l'index changent une fois par jour (ingestion du matin) : gardés une heure en mémoire,
// car /produits et le plan du site les demandent souvent et le calcul lit toutes les fiches.
let cacheProduits: { le: number; chiffres: ChiffresProduit[] } | null = null;
const DUREE_CACHE_PRODUITS = 60 * 60 * 1000;

/**
 * Chiffres de tous les types de produits. Les fiches sont lues une fois et les types reconnus en
 * JavaScript (typesDeFiche, la même règle que les liens des fiches) : beaucoup plus rapide que
 * 42 expressions régulières par fiche dans PostgreSQL.
 */
export async function chiffresProduits(): Promise<ChiffresProduit[]> {
  if (cacheProduits && Date.now() - cacheProduits.le < DUREE_CACHE_PRODUITS) return cacheProduits.chiffres;
  const fiches = await lignes<{ libelle: string; modeles: string | null; categorie: string; statut: string; publie: Date }>(
    `SELECT f.libelle, f.modeles_ou_references AS modeles, c.slug AS categorie, f.statut, f.date_publication AS publie
     FROM fiche f JOIN categorie c ON c.id = f.categorie_id WHERE f.presente_dans_source`,
  );
  const parType = new Map<string, ChiffresProduit>(TYPES_PRODUITS.map((t) => [t.slug, { slug: t.slug, n: 0, enCours: 0, dernier: null }]));
  for (const f of fiches) {
    for (const t of typesDeFiche(f.libelle, f.modeles, f.categorie)) {
      const c = parType.get(t.slug)!;
      c.n++;
      if (f.statut === "en_cours") c.enCours++;
      if (!c.dernier || f.publie > c.dernier) c.dernier = f.publie;
    }
  }
  const chiffres = [...parType.values()];
  cacheProduits = { le: Date.now(), chiffres };
  return chiffres;
}

/** Page d'un type de produit : chiffres, dernier rappel, répartitions. Null sous le seuil de publication. */
export async function produit(slug: string) {
  const t = typeProduit(slug);
  if (!t) return null;
  const params: unknown[] = [];
  const p = (valeur: unknown) => {
    params.push(valeur);
    return `$${params.length}`;
  };
  const where = `WHERE f.presente_dans_source AND ${conditionProduit(t, p)}`;
  const [chiffres, parAnnee, risques, marques, enseignes, dernier] = await Promise.all([
    ligne<{ n: number; enCours: number; recents: number; depuis: string | null }>(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours",
              count(*) FILTER (WHERE f.statut = 'en_cours' AND f.date_publication >= now() - interval '3 months')::int AS recents,
              to_char(min(f.date_publication), 'YYYY') AS depuis
       ${JOINTURES_RESUME} ${where}`,
      params,
    ),
    lignes<{ annee: string; n: number }>(
      `WITH r AS (SELECT f.date_publication AS d ${JOINTURES_RESUME} ${where})
       SELECT a::text AS annee, (SELECT count(*) FROM r WHERE extract(year FROM r.d) = a)::int AS n
       FROM generate_series((SELECT extract(year FROM min(d))::int FROM r), extract(year FROM now())::int) a ORDER BY 1`,
      params,
    ),
    lignes<Repartition>(
      `SELECT r.slug, r.libelle AS nom, count(*)::int AS n, 0 AS "enCours"
       ${JOINTURES_RESUME} JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       ${where} GROUP BY 1, 2 ORDER BY r.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 4`,
      params,
    ),
    lignes<Repartition>(
      `SELECT m.slug, m.nom, count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
       ${JOINTURES_RESUME} ${where} AND m.slug IS NOT NULL GROUP BY 1, 2 HAVING count(*) >= 2 ORDER BY 3 DESC, 2 LIMIT 5`,
      params,
    ),
    lignes<Repartition>(
      `SELECT e.slug, e.nom, count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
       ${JOINTURES_RESUME} JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id AND e.type = 'enseigne'
       ${where} GROUP BY 1, 2 HAVING count(*) >= 2 ORDER BY 3 DESC, 2 LIMIT 5`,
      params,
    ),
    ligne<RappelResume>(`SELECT ${COLONNES_RESUME} ${JOINTURES_RESUME} ${where} ORDER BY f.date_publication DESC LIMIT 1`, params),
  ]);
  const n = chiffres?.n ?? 0;
  if (n < SEUIL_PAGE_PRODUIT) return null;
  return {
    type: t,
    n,
    enCours: chiffres?.enCours ?? 0,
    recents: chiffres?.recents ?? 0,
    depuis: chiffres?.depuis ?? null,
    parAnnee,
    risques,
    marques,
    enseignes,
    dernier,
  };
}

// ------------------------------------------------------------ pages par département

/**
 * Rappels « locaux » d'un département : vendus dans quelques magasins ou départements, dont celui-ci
 * (ni partout en France, ni dans toute une région). Même définition que la carte.
 */
const LOCAL_STRICT = `(NOT f.vente_france_entiere AND f.regions_vente IS NULL AND NOT fd.par_region)`;
/** Département d'un numéro d'agrément normalisé (« 29019001 » → 29, « 97301001 » → 973). */
const DEP_AGREMENT = (a: string) => `CASE WHEN ${a} LIKE '97%' THEN left(${a}, 3) ELSE left(${a}, 2) END`;

export interface ChiffresDepartement {
  code: string;
  nom: string;
  slug: string;
  region: string;
  regionCode: string;
  /** Rappels locaux (voir LOCAL_STRICT) en cours, publiés en 12 mois, depuis 2021. */
  locauxEnCours: number;
  locaux12: number;
  locauxTotal: number;
  /** Rappels en cours vendus dans toute la région du département. */
  regionauxEnCours: number;
  /** Rappels qui citent un établissement agréé du département (produit fabriqué ou conditionné ici). */
  fabriques: number;
  etablissements: number;
  magasins: number;
  zones: number;
  population: number;
}

/** Une page de département n'est proposée aux moteurs que si elle a un contenu propre. */
export const departementIndexable = (d: ChiffresDepartement): boolean =>
  d.locaux12 >= 5 || d.locauxEnCours >= 5 || d.fabriques >= 10;

let cacheDepartements: { le: number; chiffres: ChiffresDepartement[] } | null = null;

/** Chiffres de tous les départements (index, plan du site, voisins). Gardés une heure en mémoire. */
export async function chiffresDepartements(): Promise<ChiffresDepartement[]> {
  if (cacheDepartements && Date.now() - cacheDepartements.le < DUREE_CACHE_PRODUITS) return cacheDepartements.chiffres;
  const chiffres = await lignes<ChiffresDepartement>(
    `WITH loc AS (
       SELECT fd.departement_code AS dep, f.statut, f.date_publication AS d, ${LOCAL_STRICT} AS strict, f.regions_vente IS NOT NULL AS regional
       FROM fiche_departement fd JOIN fiche f ON f.id = fd.fiche_id
       WHERE f.presente_dans_source AND NOT f.vente_france_entiere),
     etab AS (SELECT ${DEP_AGREMENT("a")} AS dep, a, f.id FROM fiche f, unnest(f.agrements) a WHERE f.presente_dans_source)
     SELECT d.code, d.nom, d.slug, r.nom AS region, r.code AS "regionCode",
       (SELECT count(*) FROM loc WHERE loc.dep = d.code AND loc.strict AND loc.statut = 'en_cours')::int AS "locauxEnCours",
       (SELECT count(*) FROM loc WHERE loc.dep = d.code AND loc.strict AND loc.d >= now() - interval '12 months')::int AS locaux12,
       (SELECT count(*) FROM loc WHERE loc.dep = d.code AND loc.strict)::int AS "locauxTotal",
       (SELECT count(*) FROM loc WHERE loc.dep = d.code AND loc.regional AND loc.statut = 'en_cours')::int AS "regionauxEnCours",
       (SELECT count(DISTINCT id) FROM etab WHERE etab.dep = d.code)::int AS fabriques,
       (SELECT count(DISTINCT a) FROM etab WHERE etab.dep = d.code)::int AS etablissements,
       (SELECT count(*) FROM magasin m WHERE m.departement_code = d.code)::int AS magasins,
       (SELECT count(*) FROM zone_conchylicole z WHERE z.departement = d.code)::int AS zones,
       coalesce((SELECT sum(c.population) FROM commune c WHERE c.departement_code = d.code), 0)::int AS population
     FROM departement d JOIN region r ON r.code = d.region_code
     ORDER BY (d.code ~ '^9[78]'), d.code`,
  );
  cacheDepartements = { le: Date.now(), chiffres };
  return chiffres;
}

/** Page d'un département : chiffres, dernier rappel local, risques, enseignes, établissements, magasins. */
export async function departementPage(slug: string) {
  const tous = await chiffresDepartements();
  const d = tous.find((x) => x.slug === slug);
  if (!d) return null;
  const dansDep = `EXISTS (SELECT 1 FROM fiche_departement fd WHERE fd.fiche_id = f.id AND fd.departement_code = $1 AND ${LOCAL_STRICT})`;
  const [dernier, risques, categories, enseignesCitees, listeEtablissements, enseignesPresentes, nationaux] = await Promise.all([
    ligne<RappelResume>(
      `SELECT ${COLONNES_RESUME} ${JOINTURES_RESUME} WHERE f.presente_dans_source AND ${dansDep} ORDER BY f.date_publication DESC LIMIT 1`,
      [d.code],
    ),
    lignes<Repartition>(
      `SELECT r.slug, r.libelle AS nom, count(*)::int AS n, 0 AS "enCours"
       ${JOINTURES_RESUME} JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       WHERE f.presente_dans_source AND ${dansDep} AND f.date_publication >= now() - interval '24 months'
       GROUP BY 1, 2 ORDER BY r.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 4`,
      [d.code],
    ),
    lignes<Repartition>(
      `SELECT c.slug, c.nom, count(*)::int AS n, 0 AS "enCours"
       ${JOINTURES_RESUME} WHERE f.presente_dans_source AND ${dansDep} AND f.date_publication >= now() - interval '24 months'
       GROUP BY 1, 2 ORDER BY c.slug IN (${FOURRE_TOUT}), 3 DESC LIMIT 4`,
      [d.code],
    ),
    lignes<Repartition>(
      `SELECT e.slug, e.nom, count(*)::int AS n, 0 AS "enCours"
       ${JOINTURES_RESUME} JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id AND e.type = 'enseigne'
       WHERE f.presente_dans_source AND ${dansDep} AND f.date_publication >= now() - interval '24 months'
       GROUP BY 1, 2 ORDER BY 3 DESC, 2 LIMIT 5`,
      [d.code],
    ),
    lignes<{ agrement: string; nom: string | null; commune: string | null; n: number; enCours: number }>(
      `SELECT x.a AS agrement, e.nom, coalesce(e.commune_nom, c.nom) AS commune, count(*)::int AS n,
              count(*) FILTER (WHERE x.statut = 'en_cours')::int AS "enCours"
       FROM (SELECT a, f.statut FROM fiche f, unnest(f.agrements) a WHERE f.presente_dans_source AND ${DEP_AGREMENT("a")} = $1) x
       LEFT JOIN etablissement e ON e.agrement = x.a LEFT JOIN commune c ON c.code = left(x.a, 5)
       GROUP BY 1, 2, 3 ORDER BY 4 DESC, 1 LIMIT 6`,
      [d.code],
    ),
    lignes<{ slug: string; nom: string; magasins: number }>(
      `SELECT e.slug, e.nom, count(*)::int AS magasins FROM magasin m JOIN enseigne e ON e.id = m.enseigne_id
       WHERE m.departement_code = $1 AND e.type = 'enseigne' GROUP BY 1, 2 ORDER BY 3 DESC, 2 LIMIT 6`,
      [d.code],
    ),
    ligne<{ n: number }>(`SELECT count(*)::int AS n FROM fiche WHERE presente_dans_source AND statut = 'en_cours' AND vente_france_entiere`),
  ]);
  const voisins = tous.filter((x) => x.regionCode === d.regionCode && x.code !== d.code);
  return {
    ...d,
    indexable: departementIndexable(d),
    dernier,
    risques,
    categories,
    enseignesCitees,
    listeEtablissements,
    enseignesPresentes,
    nationaux: nationaux?.n ?? 0,
    voisins,
  };
}
