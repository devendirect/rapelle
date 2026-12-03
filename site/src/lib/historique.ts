// « Ce qui a changé » : comparaison de deux versions successives d'une fiche
// (fiche_snapshot.payload du pipeline), traduite en phrases.

// Champs de la source → ce qu'ils représentent pour le lecteur. Les champs
// techniques (identifiants, liens internes) ne sont pas signalés.
const CHAMPS: Record<string, string> = {
  libelle: "nom du produit",
  modeles_ou_references: "modèles ou références",
  identification_produits: "codes-barres, lots ou dates",
  conditionnements: "emballage",
  date_debut_commercialisation: "dates de vente",
  date_date_fin_commercialisation: "dates de vente",
  temperature_conservation: "conservation",
  marque_salubrite: "marque de salubrité",
  zone_geographique_de_vente: "zone de vente",
  distributeurs: "magasins",
  motif_rappel: "motif du rappel",
  risques_encourus: "risques",
  preconisations_sanitaires: "conseils de santé",
  description_complementaire_risque: "description du risque",
  conduites_a_tenir_par_le_consommateur: "consignes",
  numero_contact: "numéro de contact",
  modalites_de_compensation: "remboursement ou échange",
  date_de_fin_de_la_procedure_de_rappel: "date de fin du rappel",
  informations_complementaires: "informations complémentaires",
  informations_complementaires_publiques: "informations complémentaires",
  liens_vers_les_images: "photos",
  lien_vers_la_liste_des_produits: "liste des produits",
  lien_vers_la_liste_des_distributeurs: "liste des magasins",
  categorie_produit: "catégorie",
  sous_categorie_produit: "catégorie",
  marque_produit: "marque",
};

const vide = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

/** Changements entre deux versions, en phrases courtes (« date de fin du rappel ajoutée »). */
export function changements(avant: Record<string, unknown>, apres: Record<string, unknown>): string[] {
  const phrases = new Map<string, string>();
  for (const [champ, nom] of Object.entries(CHAMPS)) {
    const a = avant[champ];
    const b = apres[champ];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    const verbe = vide(a) ? "ajouté" : vide(b) ? "retiré" : "modifié";
    // Accord au féminin et au pluriel des noms signalés.
    const feminin = /^(date|zone|description|liste|catégorie|marque|conservation|consignes|photos|informations)/.test(nom);
    const pluriel = /s$|^(codes|dates|photos|consignes|informations)/.test(nom.split(" ")[0] ?? "");
    const accord = `${verbe}${feminin ? "e" : ""}${pluriel ? "s" : ""}`;
    if (!phrases.has(nom)) phrases.set(nom, `${nom.charAt(0).toUpperCase()}${nom.slice(1)} ${accord}`);
  }
  return [...phrases.values()];
}
