import { noterTriage, normaliserValeur, type MoteurAlias } from "./engine";

// `distributeurs` contient des séparateurs irréguliers au-delà de la
// virgule — cas réel : "- auchan, carrefour, systeme u ¤- détaillants".
// Un split naïf sur ',' casse ce cas ; on découpe aussi sur '¤' et les
// retours ligne, puis on nettoie les puces ('-', '•') en tête/fin de token.
//
// Le tiret entouré d'espaces n'est volontairement PAS un séparateur : mesuré
// sur le fichier réel, l'ajouter fait passer de 13 732 à 14 810 valeurs
// distinctes, car le tiret sert aussi à l'intérieur de noms légitimes
// ("l'oasis - épicerie & drive b!o"). Seuls 2,6 % des cas y gagneraient.
export function tokeniserDistributeurs(texte: string): string[] {
  return texte
    .split(/[,\n¤]+/)
    .map((token) => token.replace(/^[\s\-•]+/, "").replace(/[\s\-•]+$/, ""))
    .map(normaliserValeur)
    .filter((token) => token.length > 0);
}

// Le motif doit apparaître comme mot (ou début de mot composé), pour éviter
// qu'un nom court ne se déclenche à l'intérieur d'un autre mot.
function contientMotif(token: string, motif: string): boolean {
  const position = token.indexOf(motif);
  if (position === -1) return false;
  const avant = position === 0 ? " " : token[position - 1]!;
  return !/[a-z0-9]/.test(avant);
}

function resoudreUnToken(moteur: MoteurAlias, token: string): number | null {
  const exact = moteur.enseignes.get(token);
  if (exact !== undefined) return exact;

  // Repli par inclusion : capture les points de vente ("e.leclerc dieppe")
  // que l'alias exact ne peut pas énumérer.
  for (const [motif, enseigneId] of moteur.motifsEnseigne) {
    if (contientMotif(token, motif)) return enseigneId;
  }
  return null;
}

// Résout chaque enseigne mentionnée vers un enseigne_id connu. Les valeurs
// non résolues partent en triage (jamais de création automatique) et sont
// simplement absentes du résultat.
export function resoudreEnseignes(moteur: MoteurAlias, texteBrut: string | null): number[] {
  if (!texteBrut) return [];

  const ids = new Set<number>();
  for (const token of tokeniserDistributeurs(texteBrut)) {
    const enseigneId = resoudreUnToken(moteur, token);
    if (enseigneId !== null) ids.add(enseigneId);
    else noterTriage(moteur, "enseigne", token);
  }
  return [...ids];
}
