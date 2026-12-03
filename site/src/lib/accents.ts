// Accents rétablis dans les noms de produits. La source écrit souvent sans
// accents (« creme fraiche », « jambon fume ») alors que les mêmes mots
// apparaissent accentués dans d'autres fiches. On remplace un mot sans accent
// par sa forme accentuée quand les fiches elles-mêmes la donnent sans
// ambiguïté : forme accentuée présente au moins 3 fois, et une seule forme
// qui domine (80 % des formes accentuées). Les mots qui existent aussi sans
// accent (« tranche », « glaces », « nappe ») ne sont jamais touchés.
import { lignes } from "./db.ts";

// Mots français corrects sans accent, que la règle de fréquence prendrait à tort
// pour des fautes (« tranche de jambon », « le rappel concerne »).
const VRAIS_MOTS = new Set(
  `tranche tranches glaces cuisine cuisines praline pralines marine marines marche marches grille grilles fixe roule tigre doses
   cause expose informe consigne consomme livres souffle retrouve ranges concerne concernes indique fabrique utilise mentionne
   compose associe transforme imprime nappe nappes marbre ambre cendre cendres saumure caille cailles dauphine affine avale
   commercialise autorise accompagne emballe ajoute ajoutes mais pate pates peche cote cotes sale sales entree entrees presse
   brule moule moules role mure mures hache haches speculoos elysee celysee comte andre ou du la a`.split(/\s+/),
);

let cache: { dico: Map<string, string>; charge: number } | null = null;
const DUREE_CACHE = 6 * 3600 * 1000;
const sansAccents = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "");

/** Dictionnaire mot sans accent → forme accentuée, tiré des fiches (mis en cache 6 h). */
export async function dictionnaireAccents(): Promise<Map<string, string>> {
  if (cache && Date.now() - cache.charge < DUREE_CACHE) return cache.dico;
  const mots = await lignes<{ m: string; n: number }>(
    `SELECT m, count(*)::int AS n
     FROM fiche f, regexp_split_to_table(lower(coalesce(f.libelle, '') || ' ' || coalesce(f.modeles_ou_references, '') || ' '
       || coalesce(f.description_complementaire_risque, '')), '[^[:alpha:]]+') AS m
     WHERE length(m) >= 4 GROUP BY 1`,
  );
  const formes = new Map<string, { m: string; n: number }[]>();
  for (const x of mots) {
    const cle = sansAccents(x.m);
    const liste = formes.get(cle) ?? [];
    liste.push(x);
    formes.set(cle, liste);
  }
  const dico = new Map<string, string>();
  for (const [cle, liste] of formes) {
    if (VRAIS_MOTS.has(cle) || !liste.some((x) => x.m === cle)) continue;
    const accentuees = liste.filter((x) => x.m !== cle).sort((a, b) => b.n - a.n);
    const total = accentuees.reduce((t, x) => t + x.n, 0);
    const sansAcc = liste.find((x) => x.m === cle)!.n;
    if (total >= 3 && accentuees[0]!.n / total >= 0.8 && total >= sansAcc * 0.5) dico.set(cle, accentuees[0]!.m);
  }
  cache = { dico, charge: Date.now() };
  return dico;
}

/** Remplace les mots sans accent connus, en gardant la majuscule initiale. */
export function accentuer(texte: string, dico: Map<string, string>): string {
  return texte.replace(/\p{L}{4,}/gu, (mot) => {
    const bas = mot.toLowerCase();
    if (bas !== sansAccents(bas)) return mot;
    const forme = dico.get(bas);
    if (!forme) return mot;
    if (mot === mot.toUpperCase()) return forme.toUpperCase();
    return mot[0] === mot[0]!.toUpperCase() ? forme.charAt(0).toUpperCase() + forme.slice(1) : forme;
  });
}
