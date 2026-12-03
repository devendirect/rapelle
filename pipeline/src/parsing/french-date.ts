import { formaterDateIso } from "./date-iso.ts";

// Parsing de dates en français, utilisé en repli par le résolveur de statut
// (piège n°2) sur des champs texte libre. Deux formats réels observés :
// numérique ("16/07/2026") et en toutes lettres, avec jour de semaine
// optionnel ("vendredi 26 juillet 2026").

const MOIS_FR: Record<string, number> = {
  janvier: 1,
  fevrier: 2,
  février: 2,
  mars: 3,
  avril: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  aout: 8,
  août: 8,
  septembre: 9,
  octobre: 10,
  novembre: 11,
  decembre: 12,
  décembre: 12,
};

const JOURS_SEMAINE_FR = new Set([
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
  "dimanche",
]);

// La validation calendaire est déléguée : "31 février" doit être rejeté,
// pas assemblé en "2026-02-31" que PostgreSQL refuserait à l'insertion.
function formaterIso(annee: number, mois: number, jour: number): string | null {
  return formaterDateIso(annee, mois, jour);
}

// "16/07/2026" ou "16/07/26" -> "2026-07-16"
export function parserDateNumeriqueFrancaise(texte: string): string | null {
  const correspondance = texte.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!correspondance) return null;
  const [, jourStr, moisStr, anneeStr] = correspondance as [string, string, string, string];
  const annee = anneeStr.length === 2 ? 2000 + Number(anneeStr) : Number(anneeStr);
  return formaterIso(annee, Number(moisStr), Number(jourStr));
}

// "vendredi 26 juillet 2026" ou "26 juillet 2026" -> "2026-07-26"
export function parserDateFrancaiseEnToutesLettres(texte: string): string | null {
  const mots = texte.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const depart = mots[0] && JOURS_SEMAINE_FR.has(mots[0]) ? 1 : 0;
  const [jourStr, moisTexte, anneeStr] = mots.slice(depart);
  if (!jourStr || !moisTexte || !anneeStr) return null;

  const jour = Number(jourStr);
  const mois = MOIS_FR[moisTexte];
  const annee = Number(anneeStr);
  if (!Number.isInteger(jour) || !mois || !Number.isInteger(annee)) return null;

  return formaterIso(annee, mois, jour);
}

export function parserDateFrancaise(texte: string): string | null {
  return parserDateNumeriqueFrancaise(texte) ?? parserDateFrancaiseEnToutesLettres(texte);
}
