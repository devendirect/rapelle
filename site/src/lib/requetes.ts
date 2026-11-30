// Toutes les lectures du site, en SQL paramétré. Le schéma est celui du
// pipeline (../pipeline/src/db/schema) : toute évolution de colonne s'y
// répercute ici.
import { ligne, lignes } from "./db.ts";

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
  departements: string[];
  /** Région, quand tous les départements de vente en font partie et la couvrent entièrement. */
  region: string | null;
  limiteMin: string | null;
  limiteMax: string | null;
  modifiee: boolean;
}

export interface Filtres {
  statut: "en_cours" | "close" | "tous";
  categorie?: string | undefined;
  sousCategorie?: string | undefined;
  risque?: string | undefined;
  marque?: string | undefined;
  enseigne?: string | undefined;
  departement?: string | undefined;
  /** Avec un département : seulement les rappels locaux (sans les ventes nationales). */
  localSeulement?: boolean | undefined;
  periode: "7j" | "30j" | "12m" | "tout";
  q?: string | undefined;
  tri: "recent" | "limite";
  page: number;
}

export const TAILLE_PAGE = 20;

// ------------------------------------------------------------ fragments

const COLONNES_RESUME = `
  f.numero_fiche AS numero, f.libelle, m.nom AS marque, f.marque_texte AS "marqueTexte",
  c.slug AS categorie, f.statut, f.date_publication AS "publieLe", f.date_fin_procedure AS "finProcedure",
  f.zone_resolution AS zone, f.vente_france_entiere AS "franceEntiere",
  coalesce((SELECT array_agg(d.nom ORDER BY d.nom) FROM fiche_departement fd JOIN departement d ON d.code = fd.departement_code
            WHERE fd.fiche_id = f.id), '{}') AS departements,
  (SELECT r.nom FROM fiche_departement fd JOIN departement d ON d.code = fd.departement_code JOIN region r ON r.code = d.region_code
   WHERE fd.fiche_id = f.id GROUP BY r.code, r.nom
   HAVING count(*) = (SELECT count(*) FROM fiche_departement x WHERE x.fiche_id = f.id)
      AND count(*) = (SELECT count(*) FROM departement y WHERE y.region_code = r.code)
      AND count(*) > 1) AS region,
  (SELECT r.libelle FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id WHERE fr.fiche_id = f.id ORDER BY r.id LIMIT 1) AS risque,
  (SELECT min(p.date_limite) FROM produit_rappele p WHERE p.fiche_id = f.id) AS "limiteMin",
  (SELECT max(coalesce(p.date_limite_fin, p.date_limite)) FROM produit_rappele p WHERE p.fiche_id = f.id) AS "limiteMax",
  EXISTS (SELECT 1 FROM evenement_fiche e WHERE e.fiche_id = f.id AND e.type = 'modification') AS modifiee`;

const JOINTURES_RESUME = `
  FROM fiche f
  JOIN categorie c ON c.id = f.categorie_id
  LEFT JOIN marque m ON m.id = f.marque_id`;

// Même expression que l'index fiche_recherche_trgm_idx (migration 0008).
const TEXTE_CHERCHE = `sans_accents(coalesce(f.libelle, '') || ' ' || coalesce(f.modeles_ou_references, '') || ' ' || coalesce(f.marque_texte, ''))`;

type CleFiltre = "statut" | "categorie" | "sousCategorie";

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
  if (f.risque) {
    clauses.push(`EXISTS (SELECT 1 FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id WHERE fr.fiche_id = f.id AND r.slug = ${p(f.risque)})`);
  }
  if (f.marque) clauses.push(`m.slug = ${p(f.marque)}`);
  if (f.enseigne) {
    clauses.push(`EXISTS (SELECT 1 FROM fiche_enseigne fe JOIN enseigne e ON e.id = fe.enseigne_id WHERE fe.fiche_id = f.id AND e.slug = ${p(f.enseigne)})`);
  }
  if (f.departement) {
    const local = `EXISTS (SELECT 1 FROM fiche_departement fd WHERE fd.fiche_id = f.id AND fd.departement_code = ${p(f.departement)})`;
    clauses.push(f.localSeulement ? local : `(${local} OR f.vente_france_entiere)`);
  }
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

  const [rappels, total, statuts, categories, sousCategories] = await Promise.all([
    lignes<RappelResume>(`SELECT ${COLONNES_RESUME} ${JOINTURES_RESUME} ${principal.where} ${ordre} ${pagination}`, principal.params),
    ligne<{ n: number }>(`SELECT count(*)::int AS n ${JOINTURES_RESUME} ${principal.where}`, principal.params),
    lignes<{ statut: string; n: number }>(
      `SELECT f.statut, count(*)::int AS n ${JOINTURES_RESUME} ${parStatut.where} GROUP BY 1`,
      parStatut.params,
    ),
    lignes<Facette>(
      `SELECT c.slug AS cle, c.nom, count(*)::int AS n ${JOINTURES_RESUME} ${parCategorie.where} GROUP BY 1, 2 ORDER BY 3 DESC`,
      parCategorie.params,
    ),
    f.categorie
      ? lignes<Facette>(
          `SELECT sc.slug AS cle, sc.nom, count(*)::int AS n ${JOINTURES_RESUME} JOIN sous_categorie sc ON sc.id = f.sous_categorie_id
           ${parSousCategorie.where} GROUP BY 1, 2 ORDER BY 3 DESC`,
          parSousCategorie.params,
        )
      : Promise.resolve([]),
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
  departements: { code: string; nom: string }[];
  evenements: { type: string; le: Date }[];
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
            f.preconisations_sanitaires AS preconisations, f.description_complementaire_risque AS "descriptionRisque",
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
    lignes<{ code: string; nom: string }>(
      `SELECT d.code, d.nom FROM fiche_departement fd JOIN departement d ON d.code = fd.departement_code WHERE fd.fiche_id = $1 ORDER BY d.code`,
      [f.id],
    ),
    lignes<{ type: string; le: Date }>(
      `SELECT type, survenu_a AS le FROM evenement_fiche WHERE fiche_id = $1 ORDER BY survenu_a DESC, id DESC`,
      [f.id],
    ),
  ]);
  return { fiche: f, produits, risques, enseignes, departements, evenements };
}

// ------------------------------------------------------------ accueil

export interface Repartition {
  slug: string;
  nom: string;
  n: number;
  enCours: number;
}

export async function accueil() {
  const [derniers, recents, categories, risquesAlim] = await Promise.all([
    lignes<RappelResume>(
      `SELECT ${COLONNES_RESUME} ${JOINTURES_RESUME} WHERE f.presente_dans_source ORDER BY f.date_publication DESC LIMIT 8`,
    ),
    ligne<{ n: number; depuis: Date }>(
      `SELECT count(*)::int AS n, (now() - interval '7 days') AS depuis FROM fiche WHERE date_publication >= now() - interval '7 days'`,
    ),
    lignes<Repartition>(
      `SELECT c.slug, c.nom, count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
       FROM fiche f JOIN categorie c ON c.id = f.categorie_id
       WHERE f.date_publication >= now() - interval '30 days' GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 5`,
    ),
    lignes<Repartition>(
      `SELECT r.slug, r.libelle AS nom, count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
       FROM fiche f JOIN categorie c ON c.id = f.categorie_id
       JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       WHERE c.slug = 'alimentation' AND f.date_publication >= now() - interval '30 days'
       GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 5`,
    ),
  ]);
  return { derniers, recents: recents?.n ?? 0, depuis: recents?.depuis ?? new Date(), categories, risquesAlim };
}

// ------------------------------------------------------------ listes de référence (12 mois)

const DOUZE_MOIS = `f.date_publication >= now() - interval '12 months'`;

export async function categories(): Promise<Repartition[]> {
  return lignes<Repartition>(
    `SELECT c.slug, c.nom, count(f.id)::int AS n, count(f.id) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
     FROM categorie c LEFT JOIN fiche f ON f.categorie_id = c.id AND ${DOUZE_MOIS}
     GROUP BY 1, 2 ORDER BY 3 DESC`,
  );
}

export async function sousCategories(categorie: string): Promise<Repartition[]> {
  return lignes<Repartition>(
    `SELECT sc.slug, sc.nom, count(f.id)::int AS n, count(f.id) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
     FROM sous_categorie sc JOIN categorie c ON c.id = sc.categorie_id
     JOIN fiche f ON f.sous_categorie_id = sc.id AND ${DOUZE_MOIS}
     WHERE c.slug = $1 GROUP BY 1, 2 ORDER BY 3 DESC`,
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
    ligne<{ n: number; enCours: number }>(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
       FROM fiche f JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       WHERE r.slug = $1 AND ${DOUZE_MOIS}`,
      [slug],
    ),
    parMoisDe(`JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id`, `r.slug = $1`, [slug]),
    lignes<Repartition>(
      `SELECT sc.slug, sc.nom, count(*)::int AS n, 0 AS "enCours"
       FROM fiche f JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       JOIN sous_categorie sc ON sc.id = f.sous_categorie_id
       WHERE r.slug = $1 AND ${DOUZE_MOIS} GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 4`,
      [slug],
    ),
  ]);
  return { ...r, n: chiffres?.n ?? 0, enCours: chiffres?.enCours ?? 0, parMois, produits };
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

export async function marque(slug: string) {
  const m = await ligne<{ slug: string; nom: string; distributeur: string | null; distributeurSlug: string | null }>(
    `SELECT m.slug, m.nom, e.nom AS distributeur, e.slug AS "distributeurSlug"
     FROM marque m LEFT JOIN enseigne e ON e.id = m.enseigne_id WHERE m.slug = $1`,
    [slug],
  );
  if (!m) return null;
  const [chiffres, parAnnee, produits] = await Promise.all([
    ligne<{ n: number; enCours: number; depuis: string | null }>(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours",
              to_char(min(f.date_publication), 'YYYY') AS depuis
       FROM fiche f JOIN marque m ON m.id = f.marque_id WHERE m.slug = $1`,
      [slug],
    ),
    lignes<{ annee: string; n: number }>(
      `SELECT to_char(f.date_publication, 'YYYY') AS annee, count(*)::int AS n
       FROM fiche f JOIN marque m ON m.id = f.marque_id WHERE m.slug = $1 GROUP BY 1 ORDER BY 1`,
      [slug],
    ),
    lignes<Repartition>(
      `SELECT sc.slug, sc.nom, count(*)::int AS n, 0 AS "enCours"
       FROM fiche f JOIN marque m ON m.id = f.marque_id JOIN sous_categorie sc ON sc.id = f.sous_categorie_id
       WHERE m.slug = $1 GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 4`,
      [slug],
    ),
  ]);
  return { ...m, n: chiffres?.n ?? 0, enCours: chiffres?.enCours ?? 0, depuis: chiffres?.depuis ?? null, parAnnee, produits };
}

export interface EnseigneResume {
  slug: string;
  nom: string;
  n: number;
  nationaux: number;
  locaux: number;
  enCours: number;
}

export async function enseignes(): Promise<EnseigneResume[]> {
  return lignes<EnseigneResume>(
    `SELECT e.slug, e.nom, count(*)::int AS n,
            count(*) FILTER (WHERE f.vente_france_entiere)::int AS nationaux,
            count(*) FILTER (WHERE NOT f.vente_france_entiere)::int AS locaux,
            count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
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
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE f.vente_france_entiere)::int AS nationaux,
              count(*) FILTER (WHERE NOT f.vente_france_entiere)::int AS locaux,
              count(*) FILTER (WHERE f.statut = 'en_cours')::int AS "enCours"
       FROM fiche f JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id
       WHERE e.slug = $1 AND ${DOUZE_MOIS}`,
      [slug],
    ),
    parMoisDe(`JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id`, `e.slug = $1`, [slug]),
    lignes<Repartition>(
      `SELECT r.slug, r.libelle AS nom, count(*)::int AS n, 0 AS "enCours"
       FROM fiche f JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id
       JOIN fiche_risque fr ON fr.fiche_id = f.id JOIN risque r ON r.id = fr.risque_id
       WHERE e.slug = $1 AND ${DOUZE_MOIS} GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 3`,
      [slug],
    ),
    lignes<{ code: string; nom: string; n: number }>(
      `SELECT d.code, d.nom, count(*)::int AS n
       FROM fiche f JOIN fiche_enseigne fe ON fe.fiche_id = f.id JOIN enseigne e ON e.id = fe.enseigne_id
       JOIN fiche_departement fd ON fd.fiche_id = f.id JOIN departement d ON d.code = fd.departement_code
       WHERE e.slug = $1 AND ${DOUZE_MOIS} GROUP BY 1, 2 ORDER BY 2`,
      [slug],
    ),
  ]);
  return { ...e, chiffres, parMois, risquesPrincipaux, departements };
}

export async function departements(): Promise<{ code: string; nom: string }[]> {
  return lignes(`SELECT code, nom FROM departement ORDER BY (code ~ '^9[78]'), code`);
}
