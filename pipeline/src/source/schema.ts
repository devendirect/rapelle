import { z } from "zod";

// Schéma "tolérant" du payload brut RappelConso (34 champs vérifiés sur le
// fichier réel du 2026-08-01, 18 276 fiches). `.passthrough()` conserve les
// clés imprévues plutôt que de les rejeter : le pipeline doit alerter sur un
// changement de schéma source (piège 6), jamais planter ni écrire des
// `undefined`. Les dates restent des chaînes ici — leur parsing (et ses cas
// tordus) est la responsabilité de `src/parsing`, pas de cette couche.
export const rappelConsoFicheSchema = z
  .object({
    id: z.number().int(),
    numero_fiche: z.string(),
    numero_version: z.number().int(),
    rappel_guid: z.string(),
    libelle: z.string(),

    date_publication: z.string(),
    date_de_fin_de_la_procedure_de_rappel: z.string().nullable(),
    date_debut_commercialisation: z.string().nullable(),
    // Nom de champ tel quel dans la source (répétition "date_date_").
    date_date_fin_commercialisation: z.string().nullable(),

    nature_juridique_rappel: z.string().nullable(),
    categorie_produit: z.string(),
    sous_categorie_produit: z.string(),
    marque_produit: z.string().nullable(),
    modeles_ou_references: z.string().nullable(),
    identification_produits: z.array(z.string()),
    conditionnements: z.string().nullable(),
    temperature_conservation: z.string().nullable(),
    marque_salubrite: z.string().nullable(),

    informations_complementaires: z.string().nullable(),
    zone_geographique_de_vente: z.string().nullable(),
    distributeurs: z.string().nullable(),
    // Nullable malgré un taux de remplissage affiché à 100,0 % (arrondi) :
    // 1 fiche sur 18 276 (a12/01630/24, origine RAPEX) a ce champ à null.
    motif_rappel: z.string().nullable(),
    risques_encourus: z.string(),
    preconisations_sanitaires: z.string().nullable(),
    description_complementaire_risque: z.string().nullable(),
    conduites_a_tenir_par_le_consommateur: z.string().nullable(),
    numero_contact: z.string().nullable(),
    modalites_de_compensation: z.string().nullable(),
    informations_complementaires_publiques: z.string().nullable(),

    // Chaîne unique, potentiellement multi-URL séparée par '|' — pas un
    // tableau JSON malgré le nom au pluriel.
    liens_vers_les_images: z.string().nullable(),
    lien_vers_la_liste_des_produits: z.string().nullable(),
    lien_vers_la_liste_des_distributeurs: z.string().nullable(),
    lien_vers_affichette_pdf: z.string(),
    lien_vers_la_fiche_rappel: z.string(),
  })
  .passthrough();

export type RappelConsoFiche = z.infer<typeof rappelConsoFicheSchema>;

const CHAMPS_CONNUS = new Set(Object.keys(rappelConsoFicheSchema.shape));

export interface DeriveSchema {
  champsInconnus: string[];
  champsDisparus: string[];
}

// Instance partagée pour le cas nominal (aucune dérive), qui représente la
// quasi-totalité des 18 276 fiches : évite d'allouer deux tableaux par fiche.
// Gelée car partagée entre tous les appelants.
const AUCUNE_DERIVE: DeriveSchema = Object.freeze({
  champsInconnus: Object.freeze([]) as unknown as string[],
  champsDisparus: Object.freeze([]) as unknown as string[],
});

// Compare les clés du payload brut à celles attendues. Ne valide pas les
// types (le schéma Zod ci-dessus s'en charge) — sert uniquement à détecter
// l'apparition/disparition de champs dans la source, pour alerter sans
// interrompre l'ingestion.
export function detecterDerive(payload: Record<string, unknown>): DeriveSchema {
  const cles = Object.keys(payload);

  // Chemin rapide : même cardinalité et toutes les clés connues => identique.
  if (cles.length === CHAMPS_CONNUS.size) {
    let toutesConnues = true;
    for (const cle of cles) {
      if (!CHAMPS_CONNUS.has(cle)) {
        toutesConnues = false;
        break;
      }
    }
    if (toutesConnues) return AUCUNE_DERIVE;
  }

  const presentes = new Set(cles);
  return {
    champsInconnus: cles.filter((c) => !CHAMPS_CONNUS.has(c)),
    champsDisparus: [...CHAMPS_CONNUS].filter((c) => !presentes.has(c)),
  };
}
