// Une date peut avoir la bonne *forme* sans exister au calendrier
// ("2026-02-31", "2021-13-45"). PostgreSQL rejette ces valeurs à l'insertion
// dans une colonne `date`, ce qui ferait échouer la fiche concernée. La
// validation par reconstruction est le seul moyen fiable de les écarter.

const REGEX_FORME_ISO = /^\d{4}-\d{2}-\d{2}$/;

function existeAuCalendrier(annee: number, mois: number, jour: number): boolean {
  const date = new Date(Date.UTC(annee, mois - 1, jour));
  return (
    date.getUTCFullYear() === annee && date.getUTCMonth() === mois - 1 && date.getUTCDate() === jour
  );
}

/** Assemble une date ISO, ou null si elle n'existe pas au calendrier. */
export function formaterDateIso(annee: number, mois: number, jour: number): string | null {
  if (!Number.isInteger(annee) || !Number.isInteger(mois) || !Number.isInteger(jour)) return null;
  if (!existeAuCalendrier(annee, mois, jour)) return null;
  return `${String(annee).padStart(4, "0")}-${String(mois).padStart(2, "0")}-${String(jour).padStart(2, "0")}`;
}

/** Vrai seulement si la chaîne est au format YYYY-MM-DD *et* existe au calendrier. */
export function estDateIsoValide(valeur: string): boolean {
  if (!REGEX_FORME_ISO.test(valeur)) return false;
  const [annee, mois, jour] = valeur.split("-").map(Number) as [number, number, number];
  return existeAuCalendrier(annee, mois, jour);
}
