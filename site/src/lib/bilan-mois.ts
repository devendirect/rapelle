// Bilan d'un mois (/bilan/2026/12) : les chiffres du mois, comparés au même mois de
// l'année d'avant (les rappels suivent les saisons) et au mois précédent. Le mois en
// cours est provisoire, comparé aux mêmes jours. Résumé par département pour la presse
// locale ; affaires du mois tirées de lib/affaires.ts.
import { affaires as toutesAffaires, type Affaire } from "./affaires.ts";
import { aujourdhuiParis, classer, lireFichesEntre, PREMIERE_ANNEE, type Classement, type LigneFiche } from "./bilan.ts";

const DUREE_CACHE = 60 * 60 * 1000;

export interface BilanMois {
  annee: number;
  mois: number;
  /** false pour le mois en cours : bilan provisoire. */
  complete: boolean;
  /** Dernier jour compté, « AAAA-MM-JJ ». */
  jusquAu: string;
  total: number;
  /** Même mois de l'année d'avant (mêmes jours pour le mois en cours). */
  totalAnPrec: number;
  /** Mois précédent, en entier (null pour le mois en cours). */
  totalMoisPrec: number | null;
  parJour: { jour: number; n: number }[];
  categories: Classement[];
  alimentation: number;
  alimentationPrec: number;
  risquesAlim: Classement[];
  risquesAutres: Classement[];
  autres: number;
  enseignes: Classement[];
  marques: Classement[];
  /** Départements qui ont eu le plus de rappels locaux (vente limitée à quelques départements). */
  departements: { code: string; n: number }[];
  /** Affaires qui ont eu des fiches ce mois-ci, avec le nombre de fiches du mois. */
  affaires: (Affaire & { nMois: number })[];
  portee: { nationale: number; regionale: number; locale: number };
  modifiees: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
const finDuMois = (annee: number, mois: number) => (mois === 12 ? `${annee + 1}-01-01` : `${annee}-${pad(mois + 1)}-01`);
const joursDansMois = (annee: number, mois: number) => new Date(Date.UTC(annee, mois, 0)).getUTCDate();

/** Mois qui ont une page, du plus ancien au plus récent : [annee, mois]. */
export function moisDisponibles(): [number, number][] {
  const aujourdhui = aujourdhuiParis();
  const finA = Number(aujourdhui.slice(0, 4));
  const finM = Number(aujourdhui.slice(5, 7));
  const liste: [number, number][] = [];
  for (let a = PREMIERE_ANNEE; a <= finA; a++) for (let m = 1; m <= 12 && (a < finA || m <= finM); m++) liste.push([a, m]);
  return liste;
}

/** Seuls les mois terminés sont proposés aux moteurs. */
export const moisIndexable = (annee: number, mois: number): boolean => `${annee}-${pad(mois)}` < aujourdhuiParis().slice(0, 7);

const cache = new Map<string, { le: number; bilan: BilanMois }>();

export async function bilanMois(annee: number, mois: number): Promise<BilanMois | null> {
  if (!moisDisponibles().some(([a, m]) => a === annee && m === mois)) return null;
  const cle = `${annee}-${pad(mois)}`;
  const enCache = cache.get(cle);
  if (enCache && Date.now() - enCache.le < DUREE_CACHE) return enCache.bilan;

  const aujourdhui = aujourdhuiParis();
  const complete = moisIndexable(annee, mois);
  const dernierJour = complete ? joursDansMois(annee, mois) : Number(aujourdhui.slice(8, 10));
  const moisPrec: [number, number] = mois === 1 ? [annee - 1, 12] : [annee, mois - 1];
  const [cour, anPrec, mPrec, listeAffaires] = await Promise.all([
    lireFichesEntre(`${cle}-01`, finDuMois(annee, mois)),
    lireFichesEntre(`${annee - 1}-${pad(mois)}-01`, finDuMois(annee - 1, mois)),
    complete ? lireFichesEntre(`${moisPrec[0]}-${pad(moisPrec[1])}-01`, finDuMois(...moisPrec)) : Promise.resolve(null),
    toutesAffaires(),
  ]);
  const jourDe = (f: LigneFiche) => Number(f.jour.slice(8, 10));
  const courantes = cour;
  // L'année d'avant, sur les mêmes jours que le mois en cours.
  const precedentes = anPrec.filter((f) => jourDe(f) <= dernierJour);
  const estAlim = (f: LigneFiche) => f.categorie === "alimentation";

  const parDep = new Map<string, number>();
  for (const f of courantes) for (const d of new Set(f.departements)) parDep.set(d, (parDep.get(d) ?? 0) + 1);
  const numeros = new Set(courantes.map((f) => f.numero));

  const resultat: BilanMois = {
    annee,
    mois,
    complete,
    jusquAu: `${cle}-${pad(dernierJour)}`,
    total: courantes.length,
    totalAnPrec: precedentes.length,
    totalMoisPrec: mPrec ? mPrec.length : null,
    parJour: Array.from({ length: dernierJour }, (_, i) => ({ jour: i + 1, n: courantes.filter((f) => jourDe(f) === i + 1).length })),
    categories: classer(courantes, precedentes, (f) => [{ s: f.categorie, n: f.categorieNom }]),
    alimentation: courantes.filter(estAlim).length,
    alimentationPrec: precedentes.filter(estAlim).length,
    risquesAlim: classer(courantes.filter(estAlim), precedentes.filter(estAlim), (f) => f.risques, 6),
    risquesAutres: classer(courantes.filter((f) => !estAlim(f)), precedentes.filter((f) => !estAlim(f)), (f) => f.risques, 5),
    autres: courantes.filter((f) => !estAlim(f)).length,
    enseignes: classer(courantes, precedentes, (f) => f.enseignes, 6),
    marques: classer(courantes, precedentes, (f) => (f.marque && f.marqueNom ? [{ s: f.marque, n: f.marqueNom }] : []), 6),
    departements: [...parDep].map(([code, n]) => ({ code, n })).sort((a, b) => b.n - a.n || a.code.localeCompare(b.code)).slice(0, 12),
    affaires: listeAffaires
      .map((a) => ({ ...a, nMois: a.numeros.filter((n) => numeros.has(n)).length }))
      .filter((a) => a.nMois > 0)
      .sort((a, b) => b.nMois - a.nMois),
    portee: {
      nationale: courantes.filter((f) => f.portee === "nationale").length,
      regionale: courantes.filter((f) => f.portee === "regionale").length,
      locale: courantes.filter((f) => f.portee === "locale").length,
    },
    modifiees: courantes.filter((f) => f.modifiee).length,
  };
  cache.set(cle, { le: Date.now(), bilan: resultat });
  return resultat;
}
