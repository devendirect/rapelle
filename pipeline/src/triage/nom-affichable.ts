// Petits mots laissés en minuscules à l'intérieur d'un nom.
const MOTS_MINUSCULES = new Set(["de", "du", "des", "la", "le", "les", "et", "d", "l", "à", "au", "aux", "en", "sur"]);

/** « carrefour le marché » → « Carrefour le Marché » ; « bmw » → « BMW ». */
export function nomAffichable(brut: string): string {
  return brut
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.,;]+$/, "")
    .split(" ")
    .map((mot, i) => {
      if (i > 0 && MOTS_MINUSCULES.has(mot)) return mot;
      // Sigle probable : aucune voyelle (« bmw », « vw », « ktm », « ds »).
      if (!/[aeiouyàâäéèêëîïôöùûü]/.test(mot)) return mot.toUpperCase();
      return mot.replace(/(^|[-'’])(\p{L})/gu, (_m, sep: string, l: string) => sep + l.toUpperCase());
    })
    .join(" ");
}
