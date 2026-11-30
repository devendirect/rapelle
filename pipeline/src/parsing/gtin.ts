// Validation de la clé de contrôle GS1, commune à EAN-8, GTIN-12, EAN-13 et
// GTIN-14. Piège n°1 : on ne fait jamais confiance à la position d'un token
// dans identification_produits — un candidat GTIN est reconnu par ce
// classificateur, jamais par son rang dans le tableau source.

const LONGUEURS_VALIDES = [8, 12, 13, 14] as const;
type LongueurGtin = (typeof LONGUEURS_VALIDES)[number];

export interface ResultatGtin {
  /** Code nettoyé (espaces retirés), tel qu'extrait — même si invalide. */
  code: string;
  longueur: LongueurGtin;
  valide: boolean;
  /** Forme canonique paddée à 14 chiffres, uniquement si la clé de contrôle est valide. */
  gtin14: string | null;
}

export function estCandidatGtin(valeur: string): boolean {
  const nettoye = valeur.replace(/\s+/g, "");
  return /^[0-9]+$/.test(nettoye) && LONGUEURS_VALIDES.includes(nettoye.length as LongueurGtin);
}

// En partant du chiffre juste à gauche de la clé de contrôle et en remontant
// vers la gauche, poids alternés 3 puis 1 (norme GS1 — indépendante de la
// longueur totale du code).
function calculerCleDeControle(chiffresSansCle: readonly number[]): number {
  let somme = 0;
  for (let i = 0; i < chiffresSansCle.length; i++) {
    const chiffre = chiffresSansCle[chiffresSansCle.length - 1 - i]!;
    somme += chiffre * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (somme % 10)) % 10;
}

export function analyserGtin(valeurBrute: string): ResultatGtin | null {
  const nettoye = valeurBrute.replace(/\s+/g, "");
  if (!/^[0-9]+$/.test(nettoye)) return null;
  if (!LONGUEURS_VALIDES.includes(nettoye.length as LongueurGtin)) return null;

  const chiffres = nettoye.split("").map(Number);
  const cleAttendue = chiffres[chiffres.length - 1]!;
  const cleCalculee = calculerCleDeControle(chiffres.slice(0, -1));
  const valide = cleCalculee === cleAttendue;

  return {
    code: nettoye,
    longueur: nettoye.length as LongueurGtin,
    valide,
    gtin14: valide ? nettoye.padStart(14, "0") : null,
  };
}
