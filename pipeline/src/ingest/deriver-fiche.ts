import { resoudreStatut, type ResolutionStatutDe, type Statut } from "../parsing/statut.ts";
import { mentionneUneListeJointe } from "../alias/enseigne.ts";
import { extrairePlagesVin } from "../parsing/lot.ts";
import { analyserSalubrite } from "../parsing/salubrite.ts";
import type { ResolutionZone, ZoneVente } from "../parsing/zone-vente.ts";
import type { RappelConsoFiche } from "../source/schema.ts";

export interface ContexteDerivation {
  presenteDansSource: boolean;
  categorieId: number;
  sousCategorieId: number;
  marqueId: number | null;
  maintenant: Date;
  /** Hash du payload observé, recopié sur la fiche pour le chemin rapide. */
  contenuHash: string;
  /** Zone de vente déjà analysée (l'analyse dépend des alias curés). */
  zone: ZoneVente;
  /** Empreinte des règles de dérivation appliquées (cf. engine). */
  empreinteDerivation: string;
}

export interface EtatFicheDerive {
  numeroFiche: string;
  sourceId: number;
  rappelGuid: string;
  contenuHash: string;
  statut: Statut;
  datePublication: Date;
  dateFinProcedure: string | null;
  dateFinProcedureResolueDe: ResolutionStatutDe;
  natureJuridiqueRappel: string | null;
  categorieId: number;
  sousCategorieId: number;
  marqueId: number | null;
  marqueTexte: string | null;
  distributeursTexte: string | null;
  libelle: string;
  modelesOuReferences: string | null;
  plagesVin: string[] | null;
  motifRappel: string | null;
  conditionnements: string | null;
  dateDebutCommercialisation: string | null;
  dateFinCommercialisation: string | null;
  temperatureConservation: string | null;
  marqueSalubrite: string | null;
  informationsComplementaires: string | null;
  zoneGeographiqueTexte: string | null;
  venteFranceEntiere: boolean;
  zoneResolution: ResolutionZone;
  regionsVente: string[] | null;
  agrements: string[] | null;
  preconisationsSanitaires: string | null;
  descriptionComplementaireRisque: string | null;
  conduitesATenirParLeConsommateur: string | null;
  numeroContact: string | null;
  modalitesDeCompensation: string | null;
  informationsComplementairesPubliques: string | null;
  liensImages: string[] | null;
  lienListeProduits: string | null;
  lienListeDistributeurs: string | null;
  distributeursListeJointe: boolean;
  lienAffichettePdf: string;
  lienFicheRappel: string;
  presenteDansSource: boolean;
  derniereObservation: Date;
  empreinteDerivation: string;
}

// La source emploie "9999-12-31" comme sentinelle signifiant « pas de fin
// prévue » (fiche 2024-07-0212). Ce n'est pas une date : la conserver ferait
// afficher « fin prévue le 31/12/9999 » et fausserait toute statistique de
// durée. Le statut reste inchangé (une date si lointaine était déjà traitée
// comme future, donc `en_cours`), et le payload brut du snapshot conserve
// bien entendu la valeur d'origine.
const SENTINELLE_SANS_FIN = "9999-12-31";

function normaliserDateFin(valeur: string | null): string | null {
  return valeur === SENTINELLE_SANS_FIN ? null : valeur;
}

// liens_vers_les_images est une chaîne source unique, potentiellement
// multi-URL séparée par '|' — jamais un tableau JSON malgré le nom.
function decouperLiensImages(valeur: string | null): string[] | null {
  if (!valeur) return null;
  const liens = valeur
    .split("|")
    .map((lien) => lien.trim())
    .filter((lien) => lien.length > 0);
  return liens.length > 0 ? liens : null;
}

// Fonction pure : traduit une fiche source validée + son contexte de
// résolution (référentiels déjà résolus) en état complet de la table
// `fiche`. Ne touche pas la base — testable indépendamment.
export function deriverEtatFiche(source: RappelConsoFiche, contexte: ContexteDerivation): EtatFicheDerive {
  const { statut, dateFinProcedure, resolueDe } = resoudreStatut({
    dateFinProcedureStructuree: normaliserDateFin(source.date_de_fin_de_la_procedure_de_rappel),
    texteLibreFallback: source.informations_complementaires_publiques,
    presenteDansSource: contexte.presenteDansSource,
    // Date d'observation en UTC, cohérente avec les dates de la source.
    dateObservation: contexte.maintenant.toISOString().slice(0, 10),
  });

  return {
    numeroFiche: source.numero_fiche,
    sourceId: source.id,
    rappelGuid: source.rappel_guid,
    contenuHash: contexte.contenuHash,
    statut,
    datePublication: new Date(source.date_publication),
    dateFinProcedure,
    dateFinProcedureResolueDe: resolueDe,
    natureJuridiqueRappel: source.nature_juridique_rappel,
    categorieId: contexte.categorieId,
    sousCategorieId: contexte.sousCategorieId,
    marqueId: contexte.marqueId,
    marqueTexte: source.marque_produit,
    distributeursTexte: source.distributeurs,
    libelle: source.libelle,
    modelesOuReferences: source.modeles_ou_references,
    plagesVin: (() => {
      const plages = extrairePlagesVin(source.modeles_ou_references);
      return plages.length > 0 ? plages : null;
    })(),
    motifRappel: source.motif_rappel,
    conditionnements: source.conditionnements,
    dateDebutCommercialisation: source.date_debut_commercialisation,
    dateFinCommercialisation: source.date_date_fin_commercialisation,
    temperatureConservation: source.temperature_conservation,
    marqueSalubrite: source.marque_salubrite,
    informationsComplementaires: source.informations_complementaires,
    zoneGeographiqueTexte: source.zone_geographique_de_vente,
    venteFranceEntiere: contexte.zone.franceEntiere,
    zoneResolution: contexte.zone.resolution,
    regionsVente: contexte.zone.regions.length > 0 ? contexte.zone.regions : null,
    agrements: (() => {
      const a = analyserSalubrite(source.marque_salubrite);
      return a.length > 0 ? a : null;
    })(),
    preconisationsSanitaires: source.preconisations_sanitaires,
    descriptionComplementaireRisque: source.description_complementaire_risque,
    conduitesATenirParLeConsommateur: source.conduites_a_tenir_par_le_consommateur,
    numeroContact: source.numero_contact,
    modalitesDeCompensation: source.modalites_de_compensation,
    informationsComplementairesPubliques: source.informations_complementaires_publiques,
    liensImages: decouperLiensImages(source.liens_vers_les_images),
    lienListeProduits: source.lien_vers_la_liste_des_produits,
    lienListeDistributeurs: source.lien_vers_la_liste_des_distributeurs,
    distributeursListeJointe:
      source.lien_vers_la_liste_des_distributeurs !== null || mentionneUneListeJointe(source.distributeurs),
    lienAffichettePdf: source.lien_vers_affichette_pdf,
    lienFicheRappel: source.lien_vers_la_fiche_rappel,
    presenteDansSource: contexte.presenteDansSource,
    derniereObservation: contexte.maintenant,
    empreinteDerivation: contexte.empreinteDerivation,
  };
}
