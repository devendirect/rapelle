import { noterTriage, type MoteurAlias } from "./engine.ts";

// Clé de regroupement d'une marque : casse, accents et ponctuation ne
// distinguent pas deux marques (« Carrefour Le Marché » / « carrefour le
// marche », « mercedes-benz » / « mercedes- benz », « bmw. »). Mesuré : 6 524
// écritures brutes pour 6 362 clés. Les alias et le triage sont indexés par
// cette clé, pour que les variantes d'écriture s'additionnent au lieu de se
// disperser.
export function cleMarque(valeur: string): string {
  return valeur
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9&+]+/g, " ")
    .trim();
}

// Valeurs qui disent « pas de marque » : ni une marque inconnue à trier, ni une
// marque à créer — elles résolvent simplement en absence de marque. « sans
// marque » seul couvre 1 619 fiches du fichier réel ; les autres sont mesurées
// sur la file de triage. La clé vide couvre les valeurs faites de ponctuation
// seule (« / », « - », « . »).
const CLES_EXCLUES = new Set([
  "",
  "sans marque",
  "sans",
  "sans marques",
  "neutre",
  "aucune",
  "aucun",
  "aucune marque",
  "non applicable",
  "nc",
  "n a",
  "na",
  "non communique",
  "sans nom",
  "marque blanche",
  "pas de marque",
  "pas de marque specifique",
  "toutes marques",
  "no name",
  "neant",
  "vrac",
  "fabrication maison",
  "fabrique sur place",
  "fabrication magasin",
]);

// « sans marque vendu au rayon stand avec service », « sans marque produit
// fumé sur place »... : une précision derrière « sans marque » reste une
// absence de marque.
export function estSansMarque(valeurBrute: string | null): boolean {
  if (valeurBrute === null) return true;
  const cle = cleMarque(valeurBrute);
  return CLES_EXCLUES.has(cle) || cle.startsWith("sans marque ");
}

export function resoudreMarque(moteur: MoteurAlias, valeurBrute: string | null): number | null {
  if (valeurBrute === null || estSansMarque(valeurBrute)) return null;
  const cle = cleMarque(valeurBrute);

  const marqueId = moteur.marques.get(cle);
  if (marqueId !== undefined) return marqueId;

  noterTriage(moteur, "marque", cle);
  return null;
}
