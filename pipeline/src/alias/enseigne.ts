import { noterTriage, normaliserValeur, type MoteurAlias } from "./engine.ts";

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

interface ResolutionToken {
  enseigneId: number;
  /** Vrai quand le token désigne un point de vente précis ("e leclerc ares"), pas l'enseigne seule. */
  pointDeVente: boolean;
}

function resoudreUnToken(moteur: MoteurAlias, token: string): ResolutionToken | null {
  const exact = moteur.enseignes.get(token);
  if (exact !== undefined) return { enseigneId: exact, pointDeVente: false };

  // Repli par inclusion : capture les points de vente ("e.leclerc dieppe")
  // que l'alias exact ne peut pas énumérer.
  for (const [motif, enseigneId] of moteur.motifsEnseigne) {
    if (contientMotif(token, motif)) return { enseigneId, pointDeVente: true };
  }
  return null;
}

// Renvoi vers un document plutôt qu'un distributeur : ni enseigne, ni triage.
const MOTIF_LISTE_JOINTE = /\bliste\b|pi[eè]ce jointe|\bpj\b|ci-joint|cf pdf|voir pdf/;

export function mentionneUneListeJointe(texteBrut: string | null): boolean {
  return texteBrut !== null && MOTIF_LISTE_JOINTE.test(texteBrut.toLowerCase());
}

// Valeurs sans information de distribution exploitable, mesurées sur la file
// de triage : pays d'export et non-réponses. Elles ne vont pas en triage.
const VALEURS_IGNOREES = new Set([
  "aucun",
  "néant",
  "neant",
  "non concerné",
  "belgique",
  "luxembourg",
  "suisse",
  "allemagne",
  "autriche",
  "espagne",
  "italie",
  "portugal",
  "pays-bas",
  "export",
]);

export interface EnseigneResolue {
  enseigneId: number;
  /** Points de vente cités pour cette enseigne, tels qu'écrits dans la source. */
  pointsDeVente: string[];
}

// Résout chaque enseigne mentionnée vers un enseigne_id connu. Les valeurs
// non résolues partent en triage (jamais de création automatique) et sont
// simplement absentes du résultat.
export function resoudreEnseignes(moteur: MoteurAlias, texteBrut: string | null): EnseigneResolue[] {
  if (!texteBrut) return [];

  const parEnseigne = new Map<number, Set<string>>();
  for (const token of tokeniserDistributeurs(texteBrut)) {
    if (VALEURS_IGNOREES.has(token) || MOTIF_LISTE_JOINTE.test(token)) continue;
    const resolution = resoudreUnToken(moteur, token);
    if (resolution === null) {
      noterTriage(moteur, "enseigne", token);
      continue;
    }
    const points = parEnseigne.get(resolution.enseigneId) ?? new Set<string>();
    if (resolution.pointDeVente) points.add(token);
    parEnseigne.set(resolution.enseigneId, points);
  }
  return [...parEnseigne].map(([enseigneId, points]) => ({ enseigneId, pointsDeVente: [...points] }));
}
