// Utilisé uniquement pour categorie/sous_categorie (référentiel propre,
// rattachement direct — voir point 9 du plan). marque/enseigne/risque ne
// génèrent jamais de slug automatiquement : ce sont des entités créées
// manuellement lors de la résolution de la file de triage.
const REGEX_DIACRITIQUES = /[̀-ͯ]/g;

export function slugifier(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(REGEX_DIACRITIQUES, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
