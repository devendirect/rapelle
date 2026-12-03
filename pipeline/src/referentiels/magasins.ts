// Magasins des enseignes suivies, d'après BANCO (Base Nationale des Commerces
// Ouverte, construite depuis OpenStreetMap, licence ODbL).
// On ne garde que les commerces dont l'enseigne OpenStreetMap (`brand`, à
// défaut `name`) correspond à une de nos enseignes : « Carrefour City » et
// « Carrefour Market » donnent Carrefour, « Super U » et « Utile » Magasins U.

export interface EnseigneConnue {
  id: number;
  slug: string;
  nom: string;
  alias: string[];
}

/** Forme de comparaison : minuscules, sans accents, mots séparés par une espace. */
export function normaliserEnseigne(t: string): string {
  return t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " et ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Enseignes dont les magasins portent d'autres noms que l'enseigne elle-même.
const NOMS_PARTICULIERS: Record<string, string> = {
  "super u": "systeme-u",
  "hyper u": "systeme-u",
  "u express": "systeme-u",
  "marche u": "systeme-u",
  utile: "systeme-u",
  "b et m": "b-et-m",
  "bm": "b-et-m",
};

// Types de commerce OpenStreetMap retenus : les magasins où l'on achète les produits
// de nos enseignes. Écarte stations-service, drives (« outpost »), agences de
// voyage, laveries… et les boulangeries qui s'appellent « Boulanger ».
export const TYPES_MAGASIN = new Set([
  "supermarket",
  "convenience",
  "department_store",
  "variety_store",
  "general",
  "frozen_food",
  "doityourself",
  "hardware",
  "garden_centre",
  "sports",
  "toys",
  "electronics",
  "books",
  "newsagent",
  "wholesale",
  "greengrocer",
  "health_food",
]);

// Points de retrait et services qui ne sont pas des magasins où l'on fait ses courses.
const EXCLUS = /\b(drive|pieton|station|carburant|location|pharmacie|parapharmacie|optique|voyages|banque)\b/;

/**
 * Rattache une enseigne OpenStreetMap à l'une des nôtres, ou null.
 * Correspondance exacte, puis enseigne suivie d'un format (« carrefour city »,
 * « intermarche super »), puis précédée d'un mot (« centre commercial e leclerc »).
 */
export function creerRattacheur(enseignes: EnseigneConnue[]): (marque: string) => number | null {
  const parCle = new Map<string, number>();
  for (const e of enseignes) {
    for (const cle of [e.nom, e.slug.replace(/-/g, " "), ...e.alias].map(normaliserEnseigne)) {
      if (cle.length >= 2 && !parCle.has(cle)) parCle.set(cle, e.id);
    }
  }
  const parSlug = new Map(enseignes.map((e) => [e.slug, e.id]));
  // Clés les plus longues d'abord : « grand frais » avant « frais ».
  const cles = [...parCle.keys()].sort((a, b) => b.length - a.length);

  return (marque: string) => {
    const n = normaliserEnseigne(marque);
    if (!n || EXCLUS.test(n)) return null;
    const particulier = NOMS_PARTICULIERS[n];
    if (particulier) return parSlug.get(particulier) ?? null;
    const exact = parCle.get(n);
    if (exact !== undefined) return exact;
    for (const cle of cles) {
      // Clés courtes (« u », « g20 ») : seulement en correspondance exacte.
      if (cle.length < 4) continue;
      if (n.startsWith(`${cle} `) || n.endsWith(` ${cle}`)) return parCle.get(cle)!;
    }
    return null;
  };
}

/** Découpe une ligne CSV (séparateur `;`, guillemets doublés). */
export function decouperLigne(ligne: string, separateur = ";"): string[] {
  const champs: string[] = [];
  let champ = "";
  let guillemets = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i]!;
    if (guillemets) {
      if (c === '"') {
        if (ligne[i + 1] === '"') {
          champ += '"';
          i++;
        } else guillemets = false;
      } else champ += c;
    } else if (c === '"') guillemets = true;
    else if (c === separateur) {
      champs.push(champ);
      champ = "";
    } else champ += c;
  }
  champs.push(champ);
  return champs;
}
