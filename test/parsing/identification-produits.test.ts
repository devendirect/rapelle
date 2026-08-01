import { describe, expect, it } from "vitest";
import { analyserIdentificationProduits } from "../../src/parsing/identification-produits";
import cas from "../fixtures/identification-produits.cases.json";

describe("analyserIdentificationProduits", () => {
  it("extrait un quadruplet régulier (code, lot, type de date, date)", () => {
    const resultat = analyserIdentificationProduits(cas.quadrupletRegulier.tokens);
    expect(resultat).toEqual([
      {
        gtinBrut: "3701002416628",
        gtin14: "03701002416628",
        gtinValide: true,
        lot: "5175n",
        dateLimite: "2026-09-12",
        typeDate: "date de durabilité minimale",
      },
    ]);
  });

  it("découpe un bloc multi-produits séparé par des tokens '|' autonomes", () => {
    const resultat = analyserIdentificationProduits(cas.multiBlocAvecPipeStandalone.tokens);
    expect(resultat).toHaveLength(3);
    expect(resultat.map((p) => p.lot)).toEqual(["l0237", "l0240", "l0244"]);
    expect(resultat.map((p) => p.dateLimite)).toEqual(["2020-11-12", "2020-11-15", "2020-11-19"]);
    expect(resultat.every((p) => p.gtinBrut === null)).toBe(true);
  });

  it("conserve un code numérique de la bonne longueur mais à clé de contrôle invalide", () => {
    const resultat = analyserIdentificationProduits(cas.codeFictifInvalide.tokens);
    expect(resultat).toEqual([
      { gtinBrut: "20200412", gtin14: null, gtinValide: false, lot: "non concerné", dateLimite: null, typeDate: null },
    ]);
  });

  it("ne crée aucune ligne pour un bloc de texte descriptif pur (sans code, date ni lot)", () => {
    const resultat = analyserIdentificationProduits(cas.texteDescriptifPurSansCode.tokens);
    expect(resultat).toEqual([]);
  });

  it("gère un bloc irrégulier (texte multi-modèles sur une seule ligne) sans lever d'exception", () => {
    expect(() => analyserIdentificationProduits(cas.blocIrregulierMultiligne.tokens)).not.toThrow();
    expect(analyserIdentificationProduits(cas.blocIrregulierMultiligne.tokens)).toEqual([]);
  });

  it("ne fait jamais confiance à la position : un GTIN valide en première position d'un bloc désordonné est quand même reconnu", () => {
    const resultat = analyserIdentificationProduits(["date de durabilité minimale", "3701002416628", "2026-09-12", "5175n"]);
    expect(resultat[0]?.gtinValide).toBe(true);
    expect(resultat[0]?.gtinBrut).toBe("3701002416628");
  });

  it("retourne un tableau vide pour un tableau de tokens vide", () => {
    expect(analyserIdentificationProduits([])).toEqual([]);
  });

  // P2-4 : un token de forme ISO mais inexistant au calendrier ne doit pas
  // finir dans produit_rappele.date_limite (colonne `date`).
  it("ne classe pas comme date un token ISO inexistant au calendrier", () => {
    const resultat = analyserIdentificationProduits(["3701002416628", "2021-13-45"]);
    expect(resultat).toHaveLength(1);
    expect(resultat[0]?.dateLimite).toBeNull();
    // Le token reste exploitable comme lot plutôt que d'être perdu.
    expect(resultat[0]?.lot).toBe("2021-13-45");
  });

  it("classe normalement une date ISO valide", () => {
    const resultat = analyserIdentificationProduits(["3701002416628", "2021-02-28"]);
    expect(resultat[0]?.dateLimite).toBe("2021-02-28");
  });
});
