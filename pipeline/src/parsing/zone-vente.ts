import communesUniques from "../referentiel/communes-uniques.json" with { type: "json" };
import { ANCIENNES_REGIONS, DEPARTEMENTS, REGIONS } from "../referentiel/territoires.ts";

// zone_geographique_de_vente est un texte libre (2 123 valeurs distinctes sur
// le fichier réel). Trois formes couvrent l'essentiel : "france entière"
// (64 %), un nom de région, ou "département (code)", séparés par '|'. La
// longue traîne mêle villes, codes postaux, adresses et renvois vers une
// liste jointe. Ce qui n'est pas reconnu n'est jamais deviné : il part en
// triage (axe "zone") pour être rattaché à la main.

export type ResolutionZone =
  | "france_entiere"
  | "departements"
  | "partielle"
  | "liste_jointe"
  | "non_resolue"
  | "absente";

export interface ZoneVente {
  franceEntiere: boolean;
  /** Codes département triés (ex. "33", "2A", "974"), sans doublon. */
  departements: string[];
  resolution: ResolutionZone;
  /** Fragments non reconnus, normalisés, destinés au triage. */
  nonReconnus: string[];
  /** Régions citées telles quelles (« Occitanie », « Alsace ») : vente régionale, pas locale. */
  regions: string[];
  /** Départements obtenus seulement en développant une région citée. */
  parRegion: string[];
}

/** Forme de comparaison : minuscules, sans accents ni ponctuation de liaison. */
export function normaliserTerritoire(valeur: string): string {
  return valeur
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[-'’_.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CODES_VALIDES = new Set(DEPARTEMENTS.map((d) => d.code));
const CODES_METROPOLE = DEPARTEMENTS.map((d) => d.code).filter((c) => !c.startsWith("97"));

// Index nom normalisé → départements. Un département est aussi trouvable sans
// son article ("reunion" comme "la reunion").
interface EntreeTerritoire {
  codes: readonly string[];
  /** Nom de région à afficher, quand l'entrée est une région de plusieurs départements. */
  region: string | null;
}

const INDEX_NOMS: ReadonlyMap<string, EntreeTerritoire> = (() => {
  const index = new Map<string, EntreeTerritoire>();
  const ajouter = (nom: string, codes: readonly string[], region: string | null) => {
    const cle = normaliserTerritoire(nom);
    if (!index.has(cle)) index.set(cle, { codes: [...codes], region: codes.length > 1 ? region : null });
  };
  for (const d of DEPARTEMENTS) {
    ajouter(d.nom, [d.code], null);
    ajouter(d.nom.replace(/^la /i, ""), [d.code], null);
  }
  for (const r of REGIONS) {
    const codes = DEPARTEMENTS.filter((d) => d.region === r.code).map((d) => d.code);
    ajouter(r.nom, codes, r.nom);
    ajouter(r.nom.replace(/^la /i, ""), codes, r.nom);
  }
  for (const [nom, codes] of Object.entries(ANCIENNES_REGIONS)) {
    const affiche = nom === "paca" ? "Provence-Alpes-Côte d'Azur" : nom.replace(/(^|\s)(\p{L})/gu, (_m, s: string, l: string) => `${s ? "-" : ""}${l.toUpperCase()}`);
    ajouter(nom, codes, affiche.replace(/-(De|Du|Des)-/g, (m) => m.toLowerCase()));
  }
  return index;
})();

const MOTIF_NATIONAL = /^(?:toute la |la )?france(?: entiere| metropolitaine| metropole)?$|^territoire national$|^national$/;
// Renvoi vers un document joint plutôt qu'une zone : on le signale sans
// l'envoyer en triage, il n'y a rien à rattacher.
const MOTIF_LISTE_JOINTE = /\bliste\b|piece jointe|\bpj\b|ci joint/;
const MOTIF_CODE_ENTRE_PARENTHESES = /\((\d{2,3}|2a|2b)\)/gi;
const MOTIF_CODE_POSTAL = /\b(\d{2}) ?(\d{3})\b/g;

// Communes dont le nom n'existe que dans un seul département (31 195 sur
// 32 677 noms) ; les homonymes ("mérignac", Gironde ou Charente) en sont
// exclus à la génération et partent donc en triage.
const COMMUNES: Readonly<Record<string, string>> = communesUniques;

// Mots qui précèdent souvent la ville dans une adresse de point de vente :
// "leclerc trélissac", "centre e.leclerc de ribeauvillé", "intermarche camon".
const MOTIF_PREFIXE_MAGASIN =
  /^(?:(?:centre|hypermarche|supermarche|magasin|marche|e|leclerc|auchan|intermarche|carrefour|market|contact|city|express|super|hyper|u|lidl|aldi|casino|cora|monoprix|franprix|netto|biocoop|ville|commune|de|du|des|d|la|le|l)\s+)+/;
const MOTIF_SUFFIXE = /\s+(?:uniquement|seulement|et (?:ses |les )?(?:environs|alentours)|agglomeration|centre ville)$/;

function chercherCommune(norme: string): string | null {
  const candidats = new Set<string>();
  const entreParentheses = norme.match(/\(([^)]+)\)/)?.[1];
  for (const base of [norme.replace(/\s*\([^)]*\)/g, ""), entreParentheses].filter((x): x is string => !!x)) {
    const v = base.replace(/\bst\b/g, "saint").replace(/\bste\b/g, "sainte").replace(MOTIF_SUFFIXE, "").trim();
    candidats.add(v);
    candidats.add(v.replace(MOTIF_PREFIXE_MAGASIN, "").trim());
  }
  for (const c of candidats) {
    const code = COMMUNES[c];
    if (code) return code;
  }
  return null;
}

function departementDuCodePostal(cp: string): string | null {
  if (cp.startsWith("97")) return cp.slice(0, 3);
  if (cp.startsWith("20")) return Number(cp) < 20200 ? "2A" : "2B";
  return cp.slice(0, 2);
}

function decouper(texte: string): string[] {
  return texte
    .split(/[|¤;,\n]+|\s\/\s|\set\s/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

/**
 * @param aliasZone valeurs brutes curées (normalisées comme dans le triage)
 *   vers leurs départements — ex. "bourg en bresse" → ["01"].
 */
export function analyserZoneVente(
  texte: string | null,
  aliasZone: ReadonlyMap<string, readonly string[]> = new Map(),
): ZoneVente {
  const vide: ZoneVente = { franceEntiere: false, departements: [], resolution: "absente", nonReconnus: [], regions: [], parRegion: [] };
  if (!texte || texte.trim().length === 0 || texte.trim().toLowerCase() === "null") return vide;

  let franceEntiere = false;
  let listeJointe = false;
  const departements = new Set<string>();
  const nonReconnus: string[] = [];
  const regions = new Set<string>();
  // Départements cités explicitement (par nom, code, ville...) : ils priment
  // sur un développement de région, qui ne dit pas « vendu ici en particulier ».
  const explicites = new Set<string>();
  const ajouter = (c: string) => {
    departements.add(c);
    explicites.add(c);
  };

  for (const brut of decouper(texte)) {
    const valeur = brut.toLowerCase().replace(/\s+/g, " ");
    const norme = normaliserTerritoire(valeur);
    if (norme.length === 0) continue;

    if (MOTIF_NATIONAL.test(norme)) {
      franceEntiere = true;
      continue;
    }
    if (MOTIF_LISTE_JOINTE.test(norme)) {
      listeJointe = true;
      continue;
    }

    // 1. Codes explicites : "gironde (33)", "haute-corse (2b)".
    const codes = [...valeur.matchAll(MOTIF_CODE_ENTRE_PARENTHESES)]
      .map((m) => m[1]!.toUpperCase())
      .filter((c) => CODES_VALIDES.has(c));
    if (codes.length > 0) {
      codes.forEach(ajouter);
      continue;
    }

    // 2. Nom de département ou de région, actuel ou ancien, y compris dans une
    // tournure du type "commercialisation dans le département de l'aisne".
    const sansPrecision = norme
      .replace(/\s*\(.*\)$/, "")
      .replace(/^.*\bdepartement (?:de la |de l |du |des |de |d )?/, "")
      .replace(/^ile de (?:la )?/, "");
    const parNom = INDEX_NOMS.get(norme) ?? INDEX_NOMS.get(sansPrecision);
    if (parNom) {
      if (parNom.region) {
        regions.add(parNom.region);
        parNom.codes.forEach((c) => departements.add(c));
      } else parNom.codes.forEach(ajouter);
      continue;
    }

    // 3. Rattachement curé à la main.
    const parAlias = aliasZone.get(valeur);
    if (parAlias) {
      parAlias.forEach(ajouter);
      continue;
    }

    // 4. Code postal dans une adresse : "33560 sainte-eulalie", "31 290 villefranche".
    const postaux = [...valeur.matchAll(MOTIF_CODE_POSTAL)]
      .map((m) => departementDuCodePostal(`${m[1]}${m[2]}`))
      .filter((c): c is string => c !== null && CODES_VALIDES.has(c));
    if (postaux.length > 0) {
      postaux.forEach(ajouter);
      continue;
    }

    // 5. Commune au nom unique, éventuellement précédée d'une enseigne.
    const parCommune = chercherCommune(norme);
    if (parCommune && CODES_VALIDES.has(parCommune)) {
      ajouter(parCommune);
      continue;
    }

    // 6. Numéro de département seul : "11", "8".
    if (/^\d{1,3}$/.test(norme)) {
      const code = norme.length === 1 ? `0${norme}` : norme;
      if (CODES_VALIDES.has(code)) {
        ajouter(code);
        continue;
      }
    }

    nonReconnus.push(valeur);
  }

  // Les 13 régions de métropole citées une à une : c'est une vente nationale.
  if (!franceEntiere && CODES_METROPOLE.every((c) => departements.has(c))) franceEntiere = true;

  let resolution: ResolutionZone;
  if (franceEntiere) resolution = "france_entiere";
  else if (departements.size > 0) resolution = nonReconnus.length > 0 ? "partielle" : "departements";
  else if (listeJointe) resolution = "liste_jointe";
  else resolution = "non_resolue";

  return {
    franceEntiere,
    // Vendu partout : la liste des départements n'apporte rien et gonflerait
    // la table de liaison de ~12 000 × 101 lignes.
    departements: franceEntiere ? [] : [...departements].sort(),
    resolution,
    nonReconnus,
    regions: franceEntiere ? [] : [...regions].sort(),
    parRegion: franceEntiere ? [] : [...departements].filter((c) => !explicites.has(c)).sort(),
  };
}
