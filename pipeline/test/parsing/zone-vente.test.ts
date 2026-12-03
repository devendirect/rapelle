import { describe, expect, it } from "vitest";
import { analyserZoneVente } from "../../src/parsing/zone-vente.ts";

// Cas tirés du fichier réel (2 123 valeurs distinctes de zone_geographique_de_vente).

describe("analyserZoneVente", () => {
  it("reconnaît la vente nationale, forme majoritaire (64 % des fiches)", () => {
    expect(analyserZoneVente("france entière")).toMatchObject({
      franceEntiere: true,
      departements: [],
      resolution: "france_entiere",
      nonReconnus: [],
    });
  });

  it("traite l'absence de zone comme absente, pas comme nationale", () => {
    expect(analyserZoneVente(null).resolution).toBe("absente");
    expect(analyserZoneVente("  ").resolution).toBe("absente");
  });

  it("lit les codes entre parenthèses et la liste séparée par '|'", () => {
    expect(analyserZoneVente("bas-rhin (67)|haut-rhin (68)").departements).toEqual(["67", "68"]);
    expect(analyserZoneVente("haute-corse (2b)").departements).toEqual(["2B"]);
    expect(analyserZoneVente("reunion (974)").departements).toEqual(["974"]);
  });

  it("développe une région actuelle en ses départements", () => {
    expect(analyserZoneVente("bretagne").departements).toEqual(["22", "29", "35", "56"]);
    expect(analyserZoneVente("corse").departements).toEqual(["2A", "2B"]);
  });

  it("développe une ancienne région sans l'étendre à la région actuelle", () => {
    expect(analyserZoneVente("alsace").departements).toEqual(["67", "68"]);
  });

  it("reconnaît un département d'outre-mer cité sans code ni article", () => {
    expect(analyserZoneVente("réunion").departements).toEqual(["974"]);
    expect(analyserZoneVente("ile de la reunion").departements).toEqual(["974"]);
  });

  it("déduit le département d'un code postal dans une adresse", () => {
    expect(analyserZoneVente("e. leclerc sainte-eulalie (33560) uniquement").departements).toEqual(["33"]);
    expect(analyserZoneVente("31 290 villefranche de lauragais").departements).toEqual(["31"]);
  });

  it("retrouve une commune au nom unique, même précédée d'une enseigne", () => {
    expect(analyserZoneVente("bourg en bresse").departements).toEqual(["01"]);
    expect(analyserZoneVente("leclerc trélissac").departements).toEqual(["24"]);
    expect(analyserZoneVente("e. leclerc paridis (nantes)").departements).toEqual(["44"]);
    expect(analyserZoneVente("leclerc st pol de léon").departements).toEqual(["29"]);
  });

  it("ne devine jamais une commune homonyme : elle part en triage", () => {
    // Mérignac existe en Gironde et en Charente.
    expect(analyserZoneVente("mérignac")).toMatchObject({
      franceEntiere: false,
      departements: [],
      resolution: "non_resolue",
      nonReconnus: ["mérignac"],
    });
  });

  it("comprend « dans le département de… »", () => {
    expect(analyserZoneVente("commercialisation dans le département de l'aisne").departements).toEqual(["02"]);
  });

  it("signale un renvoi vers une liste jointe sans l'envoyer en triage", () => {
    expect(analyserZoneVente("voir la liste des supermarchés en pièce jointe")).toMatchObject({
      franceEntiere: false,
      departements: [],
      resolution: "liste_jointe",
      nonReconnus: [],
    });
  });

  it("marque une résolution partielle quand un fragment reste inconnu", () => {
    expect(analyserZoneVente("puy de dome (63) / ille")).toMatchObject({
      franceEntiere: false,
      departements: ["63"],
      resolution: "partielle",
      nonReconnus: ["ille"],
    });
  });

  it("applique les rattachements curés à la main", () => {
    const alias = new Map([["thionville 57", ["57"]]]);
    expect(analyserZoneVente("thionville 57", alias).departements).toEqual(["57"]);
  });

  it("distingue une vente régionale d'une vente locale", () => {
    expect(analyserZoneVente("occitanie")).toMatchObject({ regions: ["Occitanie"], resolution: "departements" });
    expect(analyserZoneVente("occitanie").parRegion).toHaveLength(13);
    expect(analyserZoneVente("gironde (33)")).toMatchObject({ regions: [], parRegion: [] });
  });

  it("un département cité explicitement prime sur sa région", () => {
    const z = analyserZoneVente("nouvelle-aquitaine|gironde (33)");
    expect(z.regions).toEqual(["Nouvelle-Aquitaine"]);
    expect(z.parRegion).not.toContain("33");
    expect(z.departements).toContain("33");
  });

  it("nomme une ancienne région", () => {
    expect(analyserZoneVente("alsace").regions).toEqual(["Alsace"]);
    expect(analyserZoneVente("nord pas de calais").regions).toEqual(["Nord-Pas-de-Calais"]);
  });
});

describe("analyserZoneVente : toute la métropole", () => {
  it("traite les 13 régions de métropole comme une vente nationale", () => {
    const toutes = "auvergne-rhône-alpes|bourgogne-franche-comté|bretagne|centre-val de loire|corse|grand est|hauts-de-france|île-de-france|normandie|nouvelle-aquitaine|occitanie|pays de la loire|provence-alpes-côte d'azur";
    expect(analyserZoneVente(toutes)).toMatchObject({ franceEntiere: true, resolution: "france_entiere", departements: [], regions: [] });
  });
});
