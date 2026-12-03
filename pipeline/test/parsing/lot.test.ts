import { describe, expect, it } from "vitest";
import { analyserLot, extrairePlagesVin } from "../../src/parsing/lot.ts";

// Cas réels du champ lot d'identification_produits.

describe("analyserLot", () => {
  it("reconnaît un numéro de lot précis", () => {
    expect(analyserLot("60856138")).toEqual({ type: "precis", motifs: ["60856138"], periodeDebut: null, periodeFin: null });
    expect(analyserLot("l pl0240").type).toBe("precis");
  });

  it("reconnaît « tous les lots » et ses variantes", () => {
    expect(analyserLot("tous les lots").type).toBe("tous");
    expect(analyserLot("tous les lots de cette référence avec cette ddm").type).toBe("tous");
    expect(analyserLot("all lots").type).toBe("tous");
    expect(analyserLot("pas de numéro de lot : vrac").type).toBe("tous");
  });

  it("reconnaît un renvoi vers une liste ou une affichette", () => {
    expect(analyserLot("voir liste des produits en pièce jointe").type).toBe("liste");
    expect(analyserLot("confère affichette apposée dans chaque magasin").type).toBe("liste");
  });

  it("extrait les débuts de numéro", () => {
    expect(analyserLot("code lot commençant par 11 323")).toMatchObject({ type: "prefixe", motifs: ["11 323"] });
    expect(analyserLot("lots commençant par : l pl1 et l pl2")).toMatchObject({ type: "prefixe", motifs: ["l pl1", "l pl2"] });
  });

  it("extrait une fin de numéro", () => {
    expect(analyserLot("tous les lots qui terminent par 3 ou 7")).toMatchObject({ type: "suffixe", motifs: ["3", "7"] });
  });

  it("extrait une plage de lots", () => {
    expect(analyserLot("des lots n° 120 au lot n° 145")).toMatchObject({ type: "plage", motifs: ["120", "145"] });
  });

  it("extrait une période datée, y compris la période de fabrication d'un véhicule", () => {
    expect(analyserLot("vendu entre le 03/11/2026 et le 12/11/2026")).toMatchObject({
      type: "periode",
      periodeDebut: "2026-11-03",
      periodeFin: "2026-11-12",
    });
    expect(analyserLot("17.02.2026 - 05.03.2026")).toMatchObject({ periodeDebut: "2026-02-17", periodeFin: "2026-03-05" });
  });

  it("reconnaît une description de produit glissée à la place du lot", () => {
    expect(analyserLot("soba nouilles sechees au sarrasin bio 270g").type).toBe("description");
  });

  it("renvoie « absent » sans lot", () => {
    expect(analyserLot(null).type).toBe("absent");
    expect(analyserLot("  ").type).toBe("absent");
  });
});

describe("extrairePlagesVin", () => {
  it("extrait les plages de numéros de série d'un véhicule (fiche sr/03006/26)", () => {
    expect(extrairePlagesVin("208 v2 - ice, mhev voiture particulière. niv : vr3uphpy5s5133316 - vr3uphpx6t5049191.")).toEqual([
      "VR3UPHPY5S5133316-VR3UPHPX6T5049191",
    ]);
  });

  it("extrait plusieurs plages", () => {
    expect(
      extrairePlagesVin("ducato ng. niv : zfa250007tg054554 - zfa250000tmd51735   zfa250001tg054565 - zfa250009tmd51667."),
    ).toHaveLength(2);
  });

  it("ignore un texte sans mention de numéro de série", () => {
    expect(extrairePlagesVin("nx voiture particulière.")).toEqual([]);
  });
});

describe("analyserLot : périodes en toutes lettres", () => {
  it("lit des dates complètes en anglais", () => {
    expect(analyserLot("30 september 2019 to 20 september 2021")).toMatchObject({
      type: "periode",
      periodeDebut: "2019-09-30",
      periodeFin: "2021-09-20",
    });
  });

  it("lit des mois sans jour : du 1er du premier au dernier jour du second", () => {
    expect(analyserLot("the vehicles concerned were manufactured between april 2000 and february 2004.")).toMatchObject({
      periodeDebut: "2000-04-01",
      periodeFin: "2004-02-29",
    });
  });

  it("lit des années seules dans une tournure de période", () => {
    expect(analyserLot("the affected vehicles were manufactured between 1998 and 1999.")).toMatchObject({
      periodeDebut: "1998-01-01",
      periodeFin: "1999-12-31",
    });
    expect(analyserLot("year 2022")).toMatchObject({ periodeDebut: "2022-01-01", periodeFin: "2022-12-31" });
  });

  it("lit des dates en français", () => {
    expect(analyserLot("vendu du 2 mai 2026 au 15 juin 2026")).toMatchObject({ periodeDebut: "2026-05-02", periodeFin: "2026-06-15" });
  });

  it("ne prend pas un simple numéro pour une année", () => {
    expect(analyserLot("2083").type).toBe("precis");
  });
});

describe("analyserLot : plages d'années et de mois", () => {
  it("lit une plage d'années avec tiret", () => {
    expect(analyserLot("2024 - 2027 (ex30)")).toMatchObject({ periodeDebut: "2024-01-01", periodeFin: "2027-12-31" });
    expect(analyserLot("2020-2022")).toMatchObject({ periodeDebut: "2020-01-01", periodeFin: "2022-12-31" });
  });

  it("lit une plage mois.année", () => {
    expect(analyserLot("01.2011 - 06.2015")).toMatchObject({ periodeDebut: "2011-01-01", periodeFin: "2015-06-30" });
  });
});
