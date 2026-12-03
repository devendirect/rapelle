import { describe, expect, it } from "vitest";
import { deriverEtatFiche } from "../../src/ingest/deriver-fiche.ts";
import type { RappelConsoFiche } from "../../src/source/schema.ts";

function construireFicheSource(overrides: Partial<RappelConsoFiche> = {}): RappelConsoFiche {
  return {
    id: 1,
    numero_fiche: "2026-01-0001",
    numero_version: 1,
    rappel_guid: "guid-abc",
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
    motif_rappel: "motif",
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
    ...overrides,
  };
}

const CONTEXTE_BASE = {
  presenteDansSource: true,
  categorieId: 1,
  sousCategorieId: 2,
  marqueId: null,
  maintenant: new Date("2026-08-01T00:00:00Z"),
  contenuHash: "a".repeat(64),
  zone: { franceEntiere: true, departements: [], resolution: "france_entiere" as const, nonReconnus: [], regions: [], parRegion: [] },
  empreinteDerivation: "v2-test",
};

describe("deriverEtatFiche", () => {
  it("statut 'close' quand le champ structuré de fin de procédure est présent", () => {
    const etat = deriverEtatFiche(
      construireFicheSource({ date_de_fin_de_la_procedure_de_rappel: "2026-02-01" }),
      CONTEXTE_BASE,
    );
    expect(etat.statut).toBe("close");
    expect(etat.dateFinProcedure).toBe("2026-02-01");
    expect(etat.dateFinProcedureResolueDe).toBe("champ_structure");
  });

  it("statut incohérent (piège n°2) : champ structuré absent mais texte libre exploitable — fiche 2026-07-0108", () => {
    const etat = deriverEtatFiche(
      construireFicheSource({
        numero_fiche: "2026-07-0108",
        date_de_fin_de_la_procedure_de_rappel: null,
        informations_complementaires_publiques: "date de fin de procédure de rappel : vendredi 26 juillet 2026",
      }),
      CONTEXTE_BASE,
    );
    expect(etat.statut).toBe("close");
    expect(etat.dateFinProcedure).toBe("2026-07-26");
    expect(etat.dateFinProcedureResolueDe).toBe("texte_libre");
  });

  it("statut 'inconnu' quand la fiche n'est plus présente dans la source et n'a jamais eu de date de fin", () => {
    const etat = deriverEtatFiche(construireFicheSource(), { ...CONTEXTE_BASE, presenteDansSource: false });
    expect(etat.statut).toBe("inconnu");
    expect(etat.presenteDansSource).toBe(false);
  });

  it("scinde liens_vers_les_images (chaîne unique séparée par '|') en tableau", () => {
    const etat = deriverEtatFiche(
      construireFicheSource({
        liens_vers_les_images:
          "https://rappel.conso.gouv.fr/a.jpg|https://rappel.conso.gouv.fr/b.jpg",
      }),
      CONTEXTE_BASE,
    );
    expect(etat.liensImages).toEqual(["https://rappel.conso.gouv.fr/a.jpg", "https://rappel.conso.gouv.fr/b.jpg"]);
  });

  it("liensImages est null quand la source ne fournit aucune image", () => {
    const etat = deriverEtatFiche(construireFicheSource({ liens_vers_les_images: null }), CONTEXTE_BASE);
    expect(etat.liensImages).toBeNull();
  });

  it("reporte le champ source au nom atypique date_date_fin_commercialisation vers dateFinCommercialisation", () => {
    const etat = deriverEtatFiche(
      construireFicheSource({ date_date_fin_commercialisation: "2026-03-15" }),
      CONTEXTE_BASE,
    );
    expect(etat.dateFinCommercialisation).toBe("2026-03-15");
  });

  it("motif_rappel à null (cas réel a12/01630/24) ne fait pas planter la dérivation", () => {
    expect(() => deriverEtatFiche(construireFicheSource({ motif_rappel: null }), CONTEXTE_BASE)).not.toThrow();
  });
});
