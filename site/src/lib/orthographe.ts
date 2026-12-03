// « Vouliez-vous dire… » : correction d'une recherche sans résultat, mot par
// mot, à partir du vocabulaire réel des fiches (noms de produits et marques).
// Les fautes de frappe courantes (lettre oubliée, en trop, inversée ou
// remplacée) sont à une distance d'édition de 1 ou 2 du bon mot.
import { lignes } from "./db.ts";

interface Vocabulaire {
  /** Mot sans accent → nombre de fiches qui l'emploient. */
  frequences: Map<string, number>;
  /** Mots regroupés par longueur, pour ne comparer que les longueurs proches. */
  parLongueur: Map<number, string[]>;
  charge: number;
}

let cache: Vocabulaire | null = null;
const DUREE_CACHE = 6 * 3600 * 1000;

async function vocabulaire(): Promise<Vocabulaire> {
  if (cache && Date.now() - cache.charge < DUREE_CACHE) return cache;
  const mots = await lignes<{ mot: string; n: number }>(
    `SELECT mot, count(DISTINCT f.id)::int AS n
     FROM fiche f, regexp_split_to_table(lower(sans_accents(coalesce(f.libelle, '') || ' ' || coalesce(f.marque_texte, ''))), '[^a-z0-9]+') AS mot
     WHERE f.presente_dans_source AND length(mot) >= 3 AND mot !~ '^[0-9]+$'
     GROUP BY 1 HAVING count(DISTINCT f.id) >= 2`,
  );
  const frequences = new Map<string, number>();
  const parLongueur = new Map<number, string[]>();
  for (const { mot, n } of mots) {
    frequences.set(mot, n);
    const liste = parLongueur.get(mot.length) ?? [];
    liste.push(mot);
    parLongueur.set(mot.length, liste);
  }
  cache = { frequences, parLongueur, charge: Date.now() };
  return cache;
}

/** Distance de Damerau-Levenshtein restreinte, arrêtée au-delà de `max`. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    let minLigne = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cout = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cout);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
      minLigne = Math.min(minLigne, v);
    }
    if (minLigne > max) return max + 1;
  }
  return d[a.length]![b.length]!;
}

const sansAccents = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Recherche corrigée, ou null si aucun mot n'a besoin de l'être (ou si aucune
 * correction sûre n'existe). Un mot déjà présent dans le vocabulaire est gardé.
 */
export async function corriger(recherche: string): Promise<string | null> {
  const voc = await vocabulaire();
  let change = false;
  const mots = recherche.trim().split(/\s+/).map((brut) => {
    const mot = sansAccents(brut);
    if (mot.length < 4 || /\d/.test(mot) || voc.frequences.has(mot)) return brut;
    const max = mot.length <= 5 ? 1 : 2;
    let meilleur: { mot: string; d: number; n: number } | null = null;
    for (let l = mot.length - max; l <= mot.length + max; l++) {
      for (const candidat of voc.parLongueur.get(l) ?? []) {
        const d = distance(mot, candidat, max);
        if (d > max) continue;
        const n = voc.frequences.get(candidat) ?? 0;
        if (!meilleur || d < meilleur.d || (d === meilleur.d && n > meilleur.n)) meilleur = { mot: candidat, d, n };
      }
    }
    if (!meilleur) return brut;
    change = true;
    return meilleur.mot;
  });
  return change ? mots.join(" ") : null;
}
