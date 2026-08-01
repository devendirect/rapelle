import { noterTriage, normaliserValeur, type MoteurAlias } from "./engine";

// "sans marque" est une valeur sentinelle explicite (1 619 fiches sur le
// fichier réel) : ni une marque inconnue à trier, ni une marque à créer —
// elle résout simplement en absence de marque.
const VALEURS_EXCLUES = new Set(["sans marque"]);

export function resoudreMarque(moteur: MoteurAlias, valeurBrute: string | null): number | null {
  if (!valeurBrute) return null;
  const normalisee = normaliserValeur(valeurBrute);
  if (normalisee.length === 0 || VALEURS_EXCLUES.has(normalisee)) return null;

  const marqueId = moteur.marques.get(normalisee);
  if (marqueId !== undefined) return marqueId;

  noterTriage(moteur, "marque", normalisee);
  return null;
}
