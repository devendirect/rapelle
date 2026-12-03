// Ce qu'une ligne de liste montre d'un rappel. Principe : n'afficher que ce
// qui distingue ce rappel des autres. « Partout en France » (deux rappels sur
// trois) et « En cours » (la plupart des listes) sont le cas courant et ne
// s'affichent donc pas ; seules les exceptions apparaissent.
import { dateCourte, dateEmballage, joursAvant, libelleZone } from "./format.ts";
import type { RappelResume } from "./requetes.ts";

export interface InfosLigne {
  /** Lieu de vente quand il est limité ou inconnu ; null si vendu partout en France. */
  lieu: { texte: string; regional: boolean } | null;
  /** « E.Leclerc, Carrefour et 3 autres », ou null si aucune enseigne reconnue. */
  enseignes: string | null;
  limite: { texte: string; passee: boolean } | null;
  /** Statut à signaler ; null pour un rappel en cours. */
  statut: { classe: string; texte: string } | null;
  fin: string | null;
}

export function enseignesEnClair(noms: string[], max = 2): string | null {
  if (noms.length === 0) return null;
  if (noms.length <= max + 1) return noms.length === 1 ? noms[0]! : `${noms.slice(0, -1).join(", ")} et ${noms.at(-1)}`;
  const reste = noms.length - max;
  return `${noms.slice(0, max).join(", ")} et ${reste} autres`;
}

export function infosLigne(r: RappelResume): InfosLigne {
  const lieu = r.franceEntiere ? null : { texte: libelleZone(r.zone, r.departements, r.regions), regional: r.regions.length > 0 };

  let limite: InfosLigne["limite"] = null;
  if (r.limiteMax) {
    const passee = joursAvant(r.limiteMax) < 0;
    limite = passee
      ? { texte: `Date limite passée le ${dateEmballage(r.limiteMax).slice(0, 5)}`, passee }
      : { texte: `${r.categorie === "alimentation" ? "À consommer avant le" : "Date limite :"} ${dateEmballage(r.limiteMax)}`, passee };
  }

  const statut = r.statut === "close" ? { classe: "close", texte: "Clos" } : r.statut === "inconnu" ? { classe: "inconnu", texte: "Statut inconnu" } : null;
  const fin = r.finProcedure
    ? r.statut === "close"
      ? `le ${dateCourte(r.finProcedure, true)}`
      : `Jusqu'au ${dateCourte(r.finProcedure)}`
    : null;

  return { lieu, enseignes: enseignesEnClair(r.enseignes), limite, statut, fin };
}
