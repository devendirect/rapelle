// Marque de salubrité (ovale « FR 29.019.001 CE ») : numéro d'agrément sanitaire
// de l'établissement qui a préparé ou conditionné le produit (viandes, poissons,
// produits laitiers, œufs). Le numéro dit où se trouve l'établissement :
//   département (2 caractères, ou 3 outre-mer) + commune (3, ou 2 outre-mer)
//   + numéro d'ordre (3). Les 5 premiers caractères sont donc le code
//   commune Insee : « FR 91.432.001 » → commune 91432.
// Le champ source est du texte libre (« fr 15.196.001 ce », « 29-019-001 »,
// « FR29019001 », « aucune », « oui ») : on ne garde que les numéros
// français bien formés, jamais ceux d'un autre pays (« IT 12 345 CE »).
import { DEPARTEMENTS } from "../referentiel/territoires.ts";

const CODES_DEPARTEMENTS = new Set(DEPARTEMENTS.map((d) => d.code));

// Préfixe pays éventuel, puis département, commune et numéro d'ordre séparés
// ou non par un point, un tiret ou une espace.
const MOTIF = /(?<![a-z0-9])(?:([a-z]{1,3})\s*[-.]?\s*)?(2a|2b|97[1-6]|\d{2})\s*[-.]?\s*(\d{3}|\d{2})\s*[-.]?\s*(\d{3})(?![0-9])/gi;

/** Numéros d'agrément français trouvés dans le texte, normalisés sur 8 caractères (« 29019001 », « 2A004001 », « 97411001 »). */
export function analyserSalubrite(texte: string | null): string[] {
  if (!texte) return [];
  const trouves = new Set<string>();
  for (const m of texte.matchAll(MOTIF)) {
    const prefixe = m[1]?.toLowerCase();
    // Un autre code pays (« it », « es », « be »...) : établissement étranger.
    if (prefixe && prefixe !== "fr" && prefixe !== "f") continue;
    const departement = m[2]!.toUpperCase();
    const commune = m[3]!;
    if (!CODES_DEPARTEMENTS.has(departement)) continue;
    // Outre-mer : département sur 3 caractères et commune sur 2 ; ailleurs 2 et 3.
    const outreMer = departement.startsWith("97");
    if (commune.length !== (outreMer ? 2 : 3)) continue;
    trouves.add(`${departement}${commune}${m[4]}`);
  }
  return [...trouves].sort();
}

/** Code commune Insee d'un numéro d'agrément normalisé. */
export function communeDeLAgrement(agrement: string): string {
  return agrement.slice(0, 5);
}
