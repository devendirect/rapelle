import { describe, expect, it } from "vitest";
import { analyserIdentificationProduits } from "../../src/parsing/identification-produits.ts";
import cas from "../fixtures/identification-produits.cases.json" with { type: "json" };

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
        dateLimiteFin: null,
        typeDate: "date de durabilité minimale",
        reference: null,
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
      {
        gtinBrut: "20200412",
        gtin14: null,
        gtinValide: false,
        lot: "non concerné",
        dateLimite: null,
        dateLimiteFin: null,
        typeDate: null,
        reference: null,
      },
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

  // Format structuré « code$lot$type$date$date de fin », cas réels de 2026.
  describe("format structuré par '$'", () => {
    it("extrait code-barres, lot, type et date (fiche 2026-11-0215)", () => {
      expect(analyserIdentificationProduits(["3770001302096$60856138$date de durabilité minimale$2027-09-24$"])).toEqual([
        {
          gtinBrut: "3770001302096",
          gtin14: "03770001302096",
          gtinValide: true,
          lot: "60856138",
          dateLimite: "2027-09-24",
          dateLimiteFin: null,
          typeDate: "date de durabilité minimale",
          reference: null,
        },
      ]);
    });

    it("lit une fourchette de dates limites", () => {
      const [p] = analyserIdentificationProduits(["0204644000000$tous les lots$date limite de consommation$2026-11-06$2026-11-15"]);
      expect(p).toMatchObject({ lot: "tous les lots", dateLimite: "2026-11-06", dateLimiteFin: "2026-11-15" });
    });

    it("traite « non concerné » comme une absence de type de date", () => {
      const [p] = analyserIdentificationProduits(["$lot s45021126$non concerné$$"]);
      expect(p).toMatchObject({ gtinBrut: null, lot: "lot s45021126", typeDate: null, dateLimite: null });
    });

    it("garde en référence un code qui n'est pas un GTIN (période de fabrication d'un véhicule)", () => {
      const [p] = analyserIdentificationProduits(["17.02.2026 - 05.03.2026$$$$"]);
      expect(p).toMatchObject({ gtinBrut: null, lot: null, reference: "17.02.2026 - 05.03.2026" });
    });

    it("produit une ligne par chaîne pour une fiche à plusieurs produits", () => {
      const r = analyserIdentificationProduits([
        "4056489736738$c28921$date de durabilité minimale$2027-03-31$",
        "4056489736745$c28921$date de durabilité minimale$2027-03-31$",
      ]);
      expect(r.map((p) => p.gtinBrut)).toEqual(["4056489736738", "4056489736745"]);
    });
  });
});
