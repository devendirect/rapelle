// Export des fiches en CSV (bilans annuels, page Données) et en JSON (API) : une ligne par
// fiche, avec ce que Rappelle ajoute à la source (marque et enseignes reconnues,
// établissements, zone de vente). Point-virgule et BOM UTF-8 : le CSV s'ouvre tel quel dans
// un tableur réglé en français.
import { affaires, nomAffaire, type Affaire } from "./affaires.ts";
import { lignes } from "./db.ts";
import { urlFiche } from "./format.ts";

export interface FicheExport {
  numero: string;
  date: string;
  statut: string;
  categorie: string;
  sousCategorie: string | null;
  libelle: string;
  marque: string | null;
  marqueTexte: string | null;
  risques: string[];
  enseignes: string[];
  agrements: string[];
  portee: "nationale" | "regionale" | "locale" | "non precisee";
  departements: string[];
  modifiee: boolean;
  /** Identifiant de l'affaire dont fait partie la fiche (page /affaires/<id>), ou null. */
  affaire: string | null;
  lienFicheRappel: string;
}

/** Colonnes du CSV, dans l'ordre, avec leur description (page Données). */
export const COLONNES: [nom: string, description: string][] = [
  ["numero_fiche", "Numéro de la fiche RappelConso"],
  ["date_publication", "Date de publication, AAAA-MM-JJ, heure de Paris"],
  ["statut", "en_cours, close ou inconnu"],
  ["categorie", "Catégorie de produit (RappelConso)"],
  ["sous_categorie", "Sous-catégorie de produit (RappelConso)"],
  ["libelle", "Nom du produit, tel que publié"],
  ["marque", "Marque reconnue par Rappelle (vide si non reconnue)"],
  ["marque_texte_source", "Marque telle qu'écrite dans la fiche"],
  ["risques", "Risques, séparés par « | »"],
  ["enseignes", "Enseignes reconnues parmi les distributeurs, séparées par « | »"],
  ["agrements_sanitaires", "Numéros d'agrément lus dans la marque de salubrité, séparés par « | »"],
  ["zone_vente", "nationale, regionale, locale ou non precisee"],
  ["departements", "Codes des départements de vente quand la vente n'est pas nationale, séparés par « | »"],
  ["modifiee_apres_publication", "oui si la source a modifié la fiche après sa publication"],
  ["affaire", "Identifiant de l'affaire dont fait partie la fiche (voir affaires.csv), vide sinon"],
  ["url_rappelle", "Page de la fiche sur Rappelle"],
  ["url_rappelconso", "Fiche officielle sur RappelConso"],
];

/** Fiches publiées entre deux dates (« AAAA-MM-JJ », fin exclue, heure de Paris), la plus ancienne d'abord. */
export async function fichesExport(debut: string, fin: string, limite?: number): Promise<FicheExport[]> {
  const [fiches, liste] = await Promise.all([lireFiches(debut, fin, limite), affaires()]);
  const parNumero = new Map(liste.flatMap((a) => a.numeros.map((n) => [n, a.slug] as const)));
  return fiches.map((f) => ({ ...f, affaire: parNumero.get(f.numero) ?? null }));
}

function lireFiches(debut: string, fin: string, limite?: number): Promise<Omit<FicheExport, "affaire">[]> {
  return lignes<Omit<FicheExport, "affaire">>(
    `SELECT f.numero_fiche AS numero, to_char(f.date_publication AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS date,
            f.statut, c.nom AS categorie, sc.nom AS "sousCategorie", f.libelle, m.nom AS marque, f.marque_texte AS "marqueTexte",
            coalesce((SELECT array_agg(r.libelle ORDER BY r.id) FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id WHERE fr.fiche_id = f.id), '{}') AS risques,
            coalesce((SELECT array_agg(e.nom ORDER BY e.nom) FROM fiche_enseigne fe JOIN enseigne e ON e.id = fe.enseigne_id
                      WHERE fe.fiche_id = f.id AND e.type = 'enseigne'), '{}') AS enseignes,
            coalesce(f.agrements, '{}') AS agrements,
            CASE WHEN f.vente_france_entiere THEN 'nationale' WHEN f.regions_vente IS NOT NULL THEN 'regionale'
                 WHEN EXISTS (SELECT 1 FROM fiche_departement fd WHERE fd.fiche_id = f.id) THEN 'locale' ELSE 'non precisee' END AS portee,
            CASE WHEN f.vente_france_entiere THEN '{}'::text[] ELSE coalesce((SELECT array_agg(fd.departement_code::text ORDER BY fd.departement_code)
                      FROM fiche_departement fd WHERE fd.fiche_id = f.id), '{}') END AS departements,
            EXISTS (SELECT 1 FROM evenement_fiche e WHERE e.fiche_id = f.id AND e.type = 'modification') AS modifiee,
            f.lien_fiche_rappel AS "lienFicheRappel"
     FROM fiche f
     JOIN categorie c ON c.id = f.categorie_id
     LEFT JOIN sous_categorie sc ON sc.id = f.sous_categorie_id
     LEFT JOIN marque m ON m.id = f.marque_id
     WHERE f.presente_dans_source
       AND f.date_publication >= ($1::date)::timestamp AT TIME ZONE 'Europe/Paris'
       AND f.date_publication < ($2::date)::timestamp AT TIME ZONE 'Europe/Paris'
     ORDER BY f.date_publication, f.numero_fiche
     ${limite ? "LIMIT $3" : ""}`,
    limite ? [debut, fin, limite] : [debut, fin],
  );
}

/** Champ CSV : entre guillemets s'il contient un séparateur, un guillemet ou un saut de ligne. */
const champ = (v: unknown): string => {
  const s = v === null || v === undefined ? "" : String(v).replace(/\r?\n/g, " ");
  return /[;"]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** Le fichier CSV complet (BOM, en-tête, une ligne par fiche). */
export function enCsv(fiches: FicheExport[], base: URL): string {
  const corps = fiches.map((f) =>
    [
      f.numero,
      f.date,
      f.statut,
      f.categorie,
      f.sousCategorie,
      f.libelle,
      f.marque,
      f.marqueTexte,
      f.risques.join(" | "),
      f.enseignes.join(" | "),
      f.agrements.join(" | "),
      f.portee,
      f.departements.join(" | "),
      f.modifiee ? "oui" : "non",
      f.affaire,
      new URL(urlFiche(f.numero), base).href,
      f.lienFicheRappel,
    ]
      .map(champ)
      .join(";"),
  );
  return `\uFEFF${[COLONNES.map(([c]) => c).join(";"), ...corps].join("\r\n")}\r\n`;
}

/** Colonnes du fichier des affaires, dans l'ordre, avec leur description (page Données). */
export const COLONNES_AFFAIRES: [nom: string, description: string][] = [
  ["affaire", "Identifiant de l'affaire, repris dans la colonne affaire du fichier des fiches"],
  ["etablissement", "Nom de l'établissement d'origine (ou commune, ou agrément s'il n'est pas connu)"],
  ["agrement_sanitaire", "Numéro d'agrément de l'établissement, lu dans la marque de salubrité"],
  ["commune", "Commune de l'établissement"],
  ["departement", "Code du département de l'établissement"],
  ["nombre_fiches", "Nombre de fiches de rappel de l'affaire"],
  ["fiches_en_cours", "Nombre de ces fiches dont le rappel est encore en cours"],
  ["debut", "Date de la première fiche, AAAA-MM-JJ"],
  ["fin", "Date de la dernière fiche, AAAA-MM-JJ"],
  ["risque_principal", "Risque le plus cité par les fiches"],
  ["active", "oui si la dernière fiche a moins de 30 jours"],
  ["numeros_fiches", "Numéros des fiches, séparés par « | »"],
  ["url_rappelle", "Page de l'affaire sur Rappelle"],
];

/** Le fichier CSV des affaires (BOM, en-tête, une ligne par affaire, la plus récente d'abord). */
export function affairesEnCsv(liste: Affaire[], base: URL): string {
  const corps = liste.map((a) =>
    [
      a.slug,
      nomAffaire(a),
      a.agrement,
      a.commune,
      a.departement,
      a.n,
      a.enCours,
      a.debut,
      a.fin,
      a.risque?.nom,
      a.active ? "oui" : "non",
      a.numeros.join(" | "),
      new URL(`/affaires/${a.slug}`, base).href,
    ]
      .map(champ)
      .join(";"),
  );
  return `\uFEFF${[COLONNES_AFFAIRES.map(([c]) => c).join(";"), ...corps].join("\r\n")}\r\n`;
}

/** Réponse HTTP d'un fichier CSV à télécharger. */
export function reponseCsv(contenu: string, nomFichier: string): Response {
  return new Response(contenu, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nomFichier}"`,
      "Cache-Control": "public, max-age=3600",
      "X-Robots-Tag": "noindex",
    },
  });
}
