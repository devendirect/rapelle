// Bilan annuel des rappels (/bilan/2026) : les chiffres d'une année, comparés à
// l'année d'avant. Une seule lecture des fiches de l'année et de l'année
// précédente, agrégée ici ; le résultat est gardé une heure en mémoire.
//
// Les dates sont lues à l'heure de Paris : une fiche publiée le 1er janvier à
// 0 h 30 compte pour la nouvelle année. L'année en cours est un bilan
// provisoire, comparé à la même période de l'année d'avant.
import { lignes } from "./db.ts";

/** Première année complète de la source (les années 2018 à 2020 n'ont que quelques dizaines de fiches). */
export const PREMIERE_ANNEE = 2021;

/** Rubriques fourre-tout : jamais en tête d'un classement. */
const FOURRE_TOUT = new Set(["autre-risque", "autres", "autres-moyens-de-deplacement"]);
const DUREE_CACHE = 60 * 60 * 1000;

interface Nomme {
  s: string;
  n: string;
}

interface LigneFiche {
  numero: string;
  an: number;
  mois: number;
  /** « MM-JJ », pour comparer à la même période de l'année d'avant. */
  jourAn: string;
  jour: string;
  categorie: string;
  categorieNom: string;
  risques: Nomme[];
  marque: string | null;
  marqueNom: string | null;
  enseignes: Nomme[];
  agrements: string[];
  portee: "nationale" | "regionale" | "locale" | "non_precisee";
  modifiee: boolean;
}

export interface Classement {
  slug: string;
  nom: string;
  n: number;
  /** Même chose l'année d'avant (même période pour l'année en cours). */
  nPrec: number;
}

export interface Affaire {
  agrement: string;
  nom: string | null;
  commune: string | null;
  n: number;
  risque: string | null;
  premier: string;
  dernier: string;
}

export interface AnneeResume {
  annee: number;
  total: number;
  alimentation: number;
  listeriaAlim: number;
  complete: boolean;
}

export interface Bilan {
  annee: number;
  /** false pour l'année en cours : bilan provisoire. */
  complete: boolean;
  /** Dernier jour compté, « AAAA-MM-JJ » (31 décembre, ou aujourd'hui pour l'année en cours). */
  jusquAu: string;
  total: number;
  totalPrec: number;
  parMois: { mois: number; n: number }[];
  annees: AnneeResume[];
  categories: Classement[];
  alimentation: number;
  alimentationPrec: number;
  risquesAlim: Classement[];
  risquesAutres: Classement[];
  autres: number;
  autresPrec: number;
  affaires: Affaire[];
  marques: Classement[];
  marquesDistinctes: number;
  enseignes: Classement[];
  etablissementsDistincts: number;
  portee: Record<LigneFiche["portee"], number>;
  modifiees: number;
}

/** Aujourd'hui à Paris, « AAAA-MM-JJ ». */
export const aujourdhuiParis = (): string => new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });

export const anneeCourante = (): number => Number(aujourdhuiParis().slice(0, 4));

/** Années qui ont une page : de 2021 à l'année en cours. */
export const anneesDisponibles = (): number[] => {
  const fin = anneeCourante();
  return Array.from({ length: fin - PREMIERE_ANNEE + 1 }, (_, i) => PREMIERE_ANNEE + i);
};

/**
 * Le bilan provisoire de l'année en cours n'est proposé aux moteurs qu'à partir
 * du 1er mars : avant, quelques semaines de chiffres ne font pas un bilan.
 */
export const bilanIndexable = (annee: number): boolean => annee < anneeCourante() || aujourdhuiParis().slice(5) >= "03-01";

/** Le bilan à mettre en avant : celui de l'année en cours dès qu'il est indexable, sinon celui de l'année d'avant. */
export const anneeBilanRecent = (): number => (bilanIndexable(anneeCourante()) ? anneeCourante() : anneeCourante() - 1);

const cache = new Map<number, { le: number; bilan: Bilan }>();
let cacheAnnees: { le: number; annees: AnneeResume[] } | null = null;

/** Totaux par année depuis 2021 (alimentation et Listeria en alimentation compris). */
export async function resumeAnnees(): Promise<AnneeResume[]> {
  if (cacheAnnees && Date.now() - cacheAnnees.le < DUREE_CACHE) return cacheAnnees.annees;
  const courante = anneeCourante();
  const lues = await lignes<Omit<AnneeResume, "complete">>(
    `SELECT extract(year FROM f.date_publication AT TIME ZONE 'Europe/Paris')::int AS annee,
            count(*)::int AS total,
            count(*) FILTER (WHERE c.slug = 'alimentation')::int AS alimentation,
            count(*) FILTER (WHERE c.slug = 'alimentation' AND EXISTS (
              SELECT 1 FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id
              WHERE fr.fiche_id = f.id AND r.slug = 'listeria-monocytogenes'))::int AS "listeriaAlim"
     FROM fiche f JOIN categorie c ON c.id = f.categorie_id
     WHERE f.presente_dans_source AND f.date_publication >= make_timestamptz($1, 1, 1, 0, 0, 0, 'Europe/Paris')
     GROUP BY 1 ORDER BY 1`,
    [PREMIERE_ANNEE],
  );
  const annees = lues.map((a) => ({ ...a, complete: a.annee < courante }));
  cacheAnnees = { le: Date.now(), annees };
  return annees;
}

/** Fiches publiées pendant l'année et l'année d'avant. */
function lireFiches(annee: number): Promise<LigneFiche[]> {
  return lignes<LigneFiche>(
    `SELECT f.numero_fiche AS numero,
            extract(year FROM p.t)::int AS an, extract(month FROM p.t)::int AS mois,
            to_char(p.t, 'MM-DD') AS "jourAn", to_char(p.t, 'YYYY-MM-DD') AS jour,
            c.slug AS categorie, c.nom AS "categorieNom",
            coalesce((SELECT json_agg(json_build_object('s', r.slug, 'n', r.libelle) ORDER BY r.id)
                      FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id WHERE fr.fiche_id = f.id), '[]') AS risques,
            m.slug AS marque, m.nom AS "marqueNom",
            coalesce((SELECT json_agg(json_build_object('s', e.slug, 'n', e.nom))
                      FROM fiche_enseigne fe JOIN enseigne e ON e.id = fe.enseigne_id
                      WHERE fe.fiche_id = f.id AND e.type = 'enseigne'), '[]') AS enseignes,
            coalesce(f.agrements, '{}') AS agrements,
            CASE WHEN f.vente_france_entiere THEN 'nationale'
                 WHEN f.regions_vente IS NOT NULL THEN 'regionale'
                 WHEN EXISTS (SELECT 1 FROM fiche_departement fd WHERE fd.fiche_id = f.id) THEN 'locale'
                 ELSE 'non_precisee' END AS portee,
            EXISTS (SELECT 1 FROM evenement_fiche e WHERE e.fiche_id = f.id AND e.type = 'modification') AS modifiee
     FROM fiche f
     JOIN categorie c ON c.id = f.categorie_id
     LEFT JOIN marque m ON m.id = f.marque_id
     CROSS JOIN LATERAL (SELECT f.date_publication AT TIME ZONE 'Europe/Paris' AS t) p
     WHERE f.presente_dans_source
       AND f.date_publication >= make_timestamptz($1 - 1, 1, 1, 0, 0, 0, 'Europe/Paris')
       AND f.date_publication < make_timestamptz($1 + 1, 1, 1, 0, 0, 0, 'Europe/Paris')`,
    [annee],
  );
}

/** Compte par clé, avec la valeur de l'année d'avant ; trié, fourre-tout en dernier. */
function classer(
  courantes: LigneFiche[],
  precedentes: LigneFiche[],
  cles: (f: LigneFiche) => Nomme[],
  max = Infinity,
): Classement[] {
  const compte = (fiches: LigneFiche[]) => {
    const m = new Map<string, { nom: string; n: number }>();
    for (const f of fiches) {
      // Une fiche compte une fois par clé, même si la clé y figure deux fois.
      for (const c of new Map(cles(f).map((x) => [x.s, x.n]))) {
        const v = m.get(c[0]) ?? { nom: c[1], n: 0 };
        v.n++;
        m.set(c[0], v);
      }
    }
    return m;
  };
  const cour = compte(courantes);
  const prec = compte(precedentes);
  return [...cour]
    .map(([slug, v]) => ({ slug, nom: v.nom, n: v.n, nPrec: prec.get(slug)?.n ?? 0 }))
    .sort((a, b) => Number(FOURRE_TOUT.has(a.slug)) - Number(FOURRE_TOUT.has(b.slug)) || b.n - a.n || a.nom.localeCompare(b.nom, "fr"))
    .slice(0, max);
}

/** Les établissements agréés à l'origine du plus de fiches de l'année : les « affaires ». */
async function affaires(courantes: LigneFiche[]): Promise<Affaire[]> {
  const parAgrement = new Map<string, LigneFiche[]>();
  for (const f of courantes) {
    for (const a of new Set(f.agrements)) {
      const liste = parAgrement.get(a);
      if (liste) liste.push(f);
      else parAgrement.set(a, [f]);
    }
  }
  const tete = [...parAgrement].filter(([, fs]) => fs.length >= 5).sort((a, b) => b[1].length - a[1].length).slice(0, 8);
  if (tete.length === 0) return [];
  const noms = await lignes<{ agrement: string; nom: string | null; commune: string | null }>(
    `SELECT a AS agrement, e.nom, coalesce(e.commune_nom, c.nom) AS commune
     FROM unnest($1::text[]) a LEFT JOIN etablissement e ON e.agrement = a LEFT JOIN commune c ON c.code = left(a, 5)`,
    [tete.map(([a]) => a)],
  );
  return tete.map(([agrement, fs]) => {
    const risques = classer(fs, [], (f) => f.risques);
    const jours = fs.map((f) => f.jour).sort();
    const n = noms.find((x) => x.agrement === agrement);
    return {
      agrement,
      nom: n?.nom ?? null,
      commune: n?.commune ?? null,
      n: fs.length,
      risque: risques[0]?.nom ?? null,
      premier: jours[0] ?? "",
      dernier: jours.at(-1) ?? "",
    };
  });
}

/** Le bilan d'une année, ou null si l'année n'a pas de page. */
export async function bilan(annee: number): Promise<Bilan | null> {
  if (!anneesDisponibles().includes(annee)) return null;
  const enCache = cache.get(annee);
  if (enCache && Date.now() - enCache.le < DUREE_CACHE) return enCache.bilan;

  const aujourdhui = aujourdhuiParis();
  const complete = annee < Number(aujourdhui.slice(0, 4));
  const limite = complete ? "12-31" : aujourdhui.slice(5);
  const [fiches, annees] = await Promise.all([lireFiches(annee), resumeAnnees()]);
  const courantes = fiches.filter((f) => f.an === annee);
  // L'année d'avant, sur la même période que l'année en cours.
  const precedentes = fiches.filter((f) => f.an === annee - 1 && f.jourAn <= limite);

  const estAlim = (f: LigneFiche) => f.categorie === "alimentation";
  const alimCour = courantes.filter(estAlim);
  const alimPrec = precedentes.filter(estAlim);
  const autresCour = courantes.filter((f) => !estAlim(f));
  const autresPrec = precedentes.filter((f) => !estAlim(f));
  const dernierMois = complete ? 12 : Number(aujourdhui.slice(5, 7));
  const marques = classer(courantes, precedentes, (f) => (f.marque && f.marqueNom ? [{ s: f.marque, n: f.marqueNom }] : []));

  const resultat: Bilan = {
    annee,
    complete,
    jusquAu: complete ? `${annee}-12-31` : aujourdhui,
    total: courantes.length,
    totalPrec: precedentes.length,
    parMois: Array.from({ length: dernierMois }, (_, i) => ({ mois: i + 1, n: courantes.filter((f) => f.mois === i + 1).length })),
    annees: annees.filter((a) => a.annee <= annee),
    categories: classer(courantes, precedentes, (f) => [{ s: f.categorie, n: f.categorieNom }]),
    alimentation: alimCour.length,
    alimentationPrec: alimPrec.length,
    risquesAlim: classer(alimCour, alimPrec, (f) => f.risques, 8),
    risquesAutres: classer(autresCour, autresPrec, (f) => f.risques, 6),
    autres: autresCour.length,
    autresPrec: autresPrec.length,
    affaires: await affaires(courantes),
    marques: marques.slice(0, 10),
    marquesDistinctes: marques.length,
    enseignes: classer(courantes, precedentes, (f) => f.enseignes, 8),
    etablissementsDistincts: new Set(courantes.flatMap((f) => f.agrements)).size,
    portee: {
      nationale: courantes.filter((f) => f.portee === "nationale").length,
      regionale: courantes.filter((f) => f.portee === "regionale").length,
      locale: courantes.filter((f) => f.portee === "locale").length,
      non_precisee: courantes.filter((f) => f.portee === "non_precisee").length,
    },
    modifiees: courantes.filter((f) => f.modifiee).length,
  };
  cache.set(annee, { le: Date.now(), bilan: resultat });
  return resultat;
}

export interface LigneCsv {
  numero: string;
  date: string;
  statut: string;
  categorie: string;
  sousCategorie: string | null;
  libelle: string;
  marque: string | null;
  marqueTexte: string | null;
  risques: string | null;
  enseignes: string | null;
  agrements: string | null;
  portee: string;
  departements: string | null;
  modifiee: boolean;
  lienFicheRappel: string;
}

/** Une ligne par fiche de l'année, pour le fichier CSV du bilan. */
export function fichesCsv(annee: number): Promise<LigneCsv[]> {
  return lignes<LigneCsv>(
    `SELECT f.numero_fiche AS numero, to_char(f.date_publication AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS date,
            f.statut, c.nom AS categorie, sc.nom AS "sousCategorie", f.libelle, m.nom AS marque, f.marque_texte AS "marqueTexte",
            (SELECT string_agg(r.libelle, ' | ' ORDER BY r.id) FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id WHERE fr.fiche_id = f.id) AS risques,
            (SELECT string_agg(e.nom, ' | ' ORDER BY e.nom) FROM fiche_enseigne fe JOIN enseigne e ON e.id = fe.enseigne_id
             WHERE fe.fiche_id = f.id AND e.type = 'enseigne') AS enseignes,
            array_to_string(f.agrements, ' | ') AS agrements,
            CASE WHEN f.vente_france_entiere THEN 'nationale' WHEN f.regions_vente IS NOT NULL THEN 'regionale'
                 WHEN EXISTS (SELECT 1 FROM fiche_departement fd WHERE fd.fiche_id = f.id) THEN 'locale' ELSE 'non precisee' END AS portee,
            (SELECT string_agg(fd.departement_code, ' | ' ORDER BY fd.departement_code) FROM fiche_departement fd
             WHERE fd.fiche_id = f.id AND NOT f.vente_france_entiere) AS departements,
            EXISTS (SELECT 1 FROM evenement_fiche e WHERE e.fiche_id = f.id AND e.type = 'modification') AS modifiee,
            f.lien_fiche_rappel AS "lienFicheRappel"
     FROM fiche f
     JOIN categorie c ON c.id = f.categorie_id
     LEFT JOIN sous_categorie sc ON sc.id = f.sous_categorie_id
     LEFT JOIN marque m ON m.id = f.marque_id
     WHERE f.presente_dans_source
       AND f.date_publication >= make_timestamptz($1, 1, 1, 0, 0, 0, 'Europe/Paris')
       AND f.date_publication < make_timestamptz($1 + 1, 1, 1, 0, 0, 0, 'Europe/Paris')
     ORDER BY f.date_publication, f.numero_fiche`,
    [annee],
  );
}
