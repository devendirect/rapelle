import { describe, expect, it } from "vitest";
import { champ, codesBarresDe, lireListeRapports, lireRapport } from "../../src/referentiels/safety-gate.ts";

const ALERTE = `<notifications xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="x">
  <order>1</order>
  <caseNumber>SR/03338/26</caseNumber>
  <publicationDate>25-11-2026</publicationDate>
  <reference><![CDATA[https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10118847]]></reference>
  <category><![CDATA[Jouets]]></category>
  <product><![CDATA[Poupée]]></product>
  <brand xsi:nil="true"/>
  <name><![CDATA[Lily]]></name>
  <barcode><![CDATA[3017620422003, 1234567890123]]></barcode>
  <riskType><![CDATA[Étouffement]]></riskType>
  <notifyingCountry>France</notifyingCountry>
  <level>Risque grave</level>
  <pictures><picture><![CDATA[https://ec.europa.eu/image/1]]></picture></pictures>
</notifications>`;

describe("Safety Gate", () => {
  it("lit une valeur simple, un bloc CDATA, et ignore xsi:nil", () => {
    expect(champ(ALERTE, "caseNumber")).toBe("SR/03338/26");
    expect(champ(ALERTE, "category")).toBe("Jouets");
    expect(champ(ALERTE, "brand")).toBeNull();
    expect(champ(ALERTE, "absente")).toBeNull();
  });

  it("lit une alerte complète", () => {
    const [a] = lireRapport(`<x>${ALERTE}</x>`);
    expect(a).toMatchObject({
      numero: "SR/03338/26",
      publieLe: "2026-11-25",
      produit: "Poupée",
      marque: null,
      nom: "Lily",
      paysNotifiant: "France",
      image: "https://ec.europa.eu/image/1",
    });
    // Seul le code à clé valide est gardé.
    expect(a!.codesBarres).toEqual(["03017620422003"]);
  });

  it("écarte les codes-barres invalides ou nuls", () => {
    expect(codesBarresDe("0000000000000")).toEqual([]);
    expect(codesBarresDe("n/a")).toEqual([]);
    expect(codesBarresDe(null)).toEqual([]);
  });

  it("lit la liste des rapports", () => {
    const liste = lireListeRapports(
      "<Safety-Gate><weeklyReport><reference>Report-2026-47</reference><year>2026</year><URL>https://ec.europa.eu/r?a=1&amp;b=2</URL></weeklyReport></Safety-Gate>",
    );
    expect(liste).toEqual([{ reference: "Report-2026-47", annee: 2026, url: "https://ec.europa.eu/r?a=1&b=2" }]);
  });
});
