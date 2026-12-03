import { describe, expect, it } from "vitest";
import { detecterDerive, rappelConsoFicheSchema } from "../../src/source/schema.ts";

const PAYLOAD_MINIMAL_VALIDE = {
  id: 1,
  numero_fiche: "2026-01-0001",
  numero_version: 1,
  rappel_guid: "abc",
  libelle: "produit test",
  date_publication: "2026-01-01T00:00:00+00:00",
  date_de_fin_de_la_procedure_de_rappel: null,
  date_debut_commercialisation: null,
  date_date_fin_commercialisation: null,
  nature_juridique_rappel: null,
  categorie_produit: "alimentation",
  sous_categorie_produit: "autres produits alimentaires",
  marque_produit: null,
  modeles_ou_references: null,
  identification_produits: [],
  conditionnements: null,
  temperature_conservation: null,
  marque_salubrite: null,
  informations_complementaires: null,
  zone_geographique_de_vente: null,
  distributeurs: null,
  motif_rappel: null,
  risques_encourus: "blessures",
  preconisations_sanitaires: null,
  description_complementaire_risque: null,
  conduites_a_tenir_par_le_consommateur: null,
  numero_contact: null,
  modalites_de_compensation: null,
  informations_complementaires_publiques: null,
  liens_vers_les_images: null,
  lien_vers_la_liste_des_produits: null,
  lien_vers_la_liste_des_distributeurs: null,
  lien_vers_affichette_pdf: "https://rappel.conso.gouv.fr/x",
  lien_vers_la_fiche_rappel: "https://rappel.conso.gouv.fr/y",
};

describe("rappelConsoFicheSchema (piège n°6 — dérive de schéma)", () => {
  it("accepte un payload conforme, motif_rappel à null inclus (1 cas réel/18 276)", () => {
    const resultat = rappelConsoFicheSchema.safeParse(PAYLOAD_MINIMAL_VALIDE);
    expect(resultat.success).toBe(true);
  });

  it("conserve un champ inconnu grâce au passthrough plutôt que de le rejeter", () => {
    const resultat = rappelConsoFicheSchema.safeParse({
      ...PAYLOAD_MINIMAL_VALIDE,
      champ_ajoute_par_la_source_en_2027: "valeur",
    });
    expect(resultat.success).toBe(true);
    if (resultat.success) {
      expect((resultat.data as Record<string, unknown>)["champ_ajoute_par_la_source_en_2027"]).toBe("valeur");
    }
  });
});

describe("detecterDerive", () => {
  it("ne signale rien pour un payload conforme au schéma connu", () => {
    const derive = detecterDerive(PAYLOAD_MINIMAL_VALIDE);
    expect(derive.champsInconnus).toEqual([]);
    expect(derive.champsDisparus).toEqual([]);
  });

  it("détecte un champ inconnu (nouvelle colonne ajoutée côté source)", () => {
    const derive = detecterDerive({ ...PAYLOAD_MINIMAL_VALIDE, nouveau_champ: "x" });
    expect(derive.champsInconnus).toEqual(["nouveau_champ"]);
  });

  it("détecte un champ disparu (colonne retirée côté source) sans planter", () => {
    const { motif_rappel: _motifRappel, ...sansMotifRappel } = PAYLOAD_MINIMAL_VALIDE;
    const derive = detecterDerive(sansMotifRappel);
    expect(derive.champsDisparus).toContain("motif_rappel");
  });
});
