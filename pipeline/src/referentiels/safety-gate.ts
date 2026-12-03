// Safety Gate : système d'alerte rapide de l'Union européenne pour les produits
// dangereux non alimentaires (jouets, appareils électriques, cosmétiques…).
// Un rapport XML par semaine (en français) ; réutilisation autorisée, y compris
// commerciale, en citant la source (décision 2011/833/UE de la Commission).
import { analyserGtin } from "../parsing/gtin.ts";

export const URL_LISTE_RAPPORTS = "https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/list/xml/fr";

export interface RapportHebdo {
  reference: string;
  url: string;
  annee: number;
}

export interface AlerteEurope {
  numero: string;
  publieLe: string | null;
  categorie: string | null;
  produit: string | null;
  marque: string | null;
  nom: string | null;
  modeles: string | null;
  lots: string | null;
  /** Codes-barres valides, sur 14 chiffres. */
  codesBarres: string[];
  risque: string | null;
  danger: string | null;
  mesures: string | null;
  paysNotifiant: string | null;
  paysOrigine: string | null;
  niveau: string | null;
  image: string | null;
  lien: string | null;
}

const decoder = (t: string) =>
  t
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

/** Valeur d'une balise : texte simple ou bloc CDATA ; null si absente, vide ou xsi:nil. */
export function champ(xml: string, balise: string): string | null {
  const m = new RegExp(`<${balise}(?:\\s[^>]*)?>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))</${balise}>`).exec(xml);
  if (!m) return null;
  const v = (m[1] ?? decoder(m[2] ?? "")).replace(/\s+/g, " ").trim();
  return v.length > 0 ? v : null;
}

export function lireListeRapports(xml: string): RapportHebdo[] {
  return [...xml.matchAll(/<weeklyReport>([\s\S]*?)<\/weeklyReport>/g)].flatMap((m) => {
    const bloc = m[1]!;
    const reference = champ(bloc, "reference");
    const url = champ(bloc, "URL");
    const annee = Number(champ(bloc, "year"));
    return reference && url ? [{ reference, url, annee }] : [];
  });
}

/** Codes-barres valides cités dans le champ (plusieurs possibles, séparés par des virgules ou des espaces). */
export function codesBarresDe(texte: string | null): string[] {
  if (!texte) return [];
  const codes = new Set<string>();
  for (const m of texte.matchAll(/\d[\d ]{6,16}\d/g)) {
    const g = analyserGtin(m[0].replace(/\s+/g, ""));
    if (g?.gtin14 && !/^0+$/.test(g.gtin14)) codes.add(g.gtin14);
  }
  return [...codes].sort();
}

const dateIso = (d: string | null) => {
  const m = d ? /^(\d{2})-(\d{2})-(\d{4})$/.exec(d) : null;
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

export function lireRapport(xml: string): AlerteEurope[] {
  return [...xml.matchAll(/<notifications\b[^>]*>([\s\S]*?)<\/notifications>/g)].flatMap((m) => {
    const n = m[1]!;
    const numero = champ(n, "caseNumber");
    if (!numero) return [];
    return [
      {
        numero,
        publieLe: dateIso(champ(n, "publicationDate")),
        categorie: champ(n, "category"),
        produit: champ(n, "product"),
        marque: champ(n, "brand"),
        nom: champ(n, "name"),
        modeles: champ(n, "type_numberOfModel"),
        lots: champ(n, "batchNumber"),
        codesBarres: codesBarresDe(champ(n, "barcode")),
        risque: champ(n, "riskType"),
        danger: champ(n, "danger"),
        mesures: champ(n, "measures"),
        paysNotifiant: champ(n, "notifyingCountry"),
        paysOrigine: champ(n, "countryOfOrigin"),
        niveau: champ(n, "level"),
        image: champ(n, "picture"),
        lien: champ(n, "reference"),
      },
    ];
  });
}
