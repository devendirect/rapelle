// Regroupe les rappels d'une même série : une marque qui rappelle plusieurs
// produits le même jour (« 5 chocolats Maison Guinguet ») occupe une seule
// entrée de liste au lieu de cinq lignes presque identiques.
import { nomMarque } from "./format.ts";
import type { RappelResume } from "./requetes.ts";

export type Entree = { type: "un"; rappel: RappelResume } | { type: "serie"; marque: string; rappels: RappelResume[] };

/** Nombre minimal de rappels consécutifs pour former une série. */
const TAILLE_SERIE = 3;

const jour = (d: Date) => new Date(d).toISOString().slice(0, 10);

/**
 * Regroupe les rappels consécutifs de même marque publiés le même jour. L'ordre
 * de la liste est conservé ; seuls les voisins sont regroupés.
 */
export function grouperSeries(rappels: RappelResume[]): Entree[] {
  const entrees: Entree[] = [];
  let i = 0;
  while (i < rappels.length) {
    const r = rappels[i]!;
    const marque = nomMarque(r.marque, r.marqueTexte);
    let j = i + 1;
    if (marque !== "Sans marque") {
      while (j < rappels.length) {
        const s = rappels[j]!;
        if (nomMarque(s.marque, s.marqueTexte) !== marque || jour(s.publieLe) !== jour(r.publieLe)) break;
        j++;
      }
    }
    if (j - i >= TAILLE_SERIE) entrees.push({ type: "serie", marque, rappels: rappels.slice(i, j) });
    else for (const x of rappels.slice(i, j)) entrees.push({ type: "un", rappel: x });
    i = j;
  }
  return entrees;
}
