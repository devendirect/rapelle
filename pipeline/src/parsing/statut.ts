import { parserDateFrancaise } from "./french-date.ts";

// Piège n°2 : le statut ne se déduit pas fiablement du champ prévu pour ça.
// Sur le fichier réel, seules 4 fiches/18 276 nécessitent le repli texte
// libre — ce n'est pas un moteur NLP général, juste une règle ciblée sur les
// formulations effectivement observées dans informations_complementaires_publiques.

export type Statut = "en_cours" | "close" | "inconnu";
export type ResolutionStatutDe = "champ_structure" | "texte_libre" | "absente";

export interface EntreeResolutionStatut {
  /** Valeur (déjà en ISO ou vide/absente) du champ structuré de la source. */
  dateFinProcedureStructuree: string | null;
  /** informations_complementaires_publiques, utilisé en dernier recours. */
  texteLibreFallback: string | null;
  /** Présente dans le fichier source lors de cette exécution (piège n°3). */
  presenteDansSource: boolean;
  /** Date du jour au format ISO (YYYY-MM-DD), pour situer la date de fin. */
  dateObservation: string;
}

export interface ResultatStatut {
  statut: Statut;
  dateFinProcedure: string | null;
  resolueDe: ResolutionStatutDe;
}

const REGEX_ABSENCE_EXPLICITE = /il n'y a pas de date( limite)? de fin de procédure/i;
const REGEX_MENTION_FIN_PROCEDURE = /date de fin de procédure(?: de rappel)?\s*:\s*([^\n,.;]+)/i;

// Cas réel : "il n'y a pas de date limite de fin de procédure, les pièces de
// rechange seront disponibles pour la durée de vie des produits affectés."
// -> ce n'est pas un échec de parsing, c'est une absence explicite de date.
type MentionExtraite = { type: "date"; valeur: string } | { type: "absence_explicite" } | null;

function extraireMentionFinProcedure(texte: string): MentionExtraite {
  if (REGEX_ABSENCE_EXPLICITE.test(texte)) {
    return { type: "absence_explicite" };
  }
  const correspondance = texte.match(REGEX_MENTION_FIN_PROCEDURE);
  const brut = correspondance?.[1]?.trim();
  if (!brut) return null;
  const date = parserDateFrancaise(brut);
  return date ? { type: "date", valeur: date } : null;
}

// Une date de fin annoncée ne signifie pas que la procédure est terminée :
// elle peut être dans le futur (237 fiches du fichier au 2026-08-01).
// Comparaison stricte — on n'affiche `close` qu'une fois le jour révolu :
// présenter comme terminé un rappel encore actif est l'erreur qu'un service
// d'alerte grand public ne doit pas commettre. Les deux dates sont au format
// ISO, dont l'ordre lexicographique coïncide avec l'ordre chronologique.
function statutSelonDateFin(dateFin: string, dateObservation: string): Statut {
  return dateFin < dateObservation ? "close" : "en_cours";
}

export function resoudreStatut(entree: EntreeResolutionStatut): ResultatStatut {
  if (entree.dateFinProcedureStructuree) {
    return {
      statut: statutSelonDateFin(entree.dateFinProcedureStructuree, entree.dateObservation),
      dateFinProcedure: entree.dateFinProcedureStructuree,
      resolueDe: "champ_structure",
    };
  }

  if (entree.texteLibreFallback) {
    const mention = extraireMentionFinProcedure(entree.texteLibreFallback);
    if (mention?.type === "date") {
      return {
        statut: statutSelonDateFin(mention.valeur, entree.dateObservation),
        dateFinProcedure: mention.valeur,
        resolueDe: "texte_libre",
      };
    }
    if (mention?.type === "absence_explicite") {
      return { statut: "en_cours", dateFinProcedure: null, resolueDe: "absente" };
    }
  }

  if (!entree.presenteDansSource) {
    return { statut: "inconnu", dateFinProcedure: null, resolueDe: "absente" };
  }

  return { statut: "en_cours", dateFinProcedure: null, resolueDe: "absente" };
}
