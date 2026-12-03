import { describe, expect, it } from "vitest";
import { normaliserValeur } from "../../src/alias/engine.ts";
import { tokeniserDistributeurs } from "../../src/alias/enseigne.ts";
import { tokeniserRisques } from "../../src/alias/risque.ts";

// Ces tests couvrent uniquement les fonctions pures (tokenisation,
// normalisation). resoudreMarque/resoudreEnseignes/resoudreRisques et
// enregistrerTriage nécessitent une connexion Postgres réelle et sont
// couverts par les tests d'intégration de l'ingesteur.

describe("normaliserValeur", () => {
  it("met en minuscules, trim et compacte les espaces", () => {
    expect(normaliserValeur("  Système   U  ")).toBe("système u");
  });
});

describe("tokeniserDistributeurs", () => {
  it("gère les séparateurs irréguliers du cas réel (virgule, '¤', puces)", () => {
    expect(tokeniserDistributeurs("- auchan, carrefour, systeme u ¤- détaillants")).toEqual([
      "auchan",
      "carrefour",
      "systeme u",
      "détaillants",
    ]);
  });

  it("gère les collisions de casse/apostrophe sans les fusionner (fait par la table d'alias, pas le tokenizer)", () => {
    expect(tokeniserDistributeurs("Leclerc, E.Leclerc")).toEqual(["leclerc", "e.leclerc"]);
  });

  it("ignore les tokens vides issus de délimiteurs consécutifs", () => {
    expect(tokeniserDistributeurs("auchan,,\n\ncarrefour")).toEqual(["auchan", "carrefour"]);
  });

  it("retourne un tableau vide pour une chaîne vide", () => {
    expect(tokeniserDistributeurs("")).toEqual([]);
  });
});

describe("tokeniserRisques", () => {
  it("ne découpe pas sur les virgules internes aux parenthèses — cas réel du brief", () => {
    expect(tokeniserRisques("corps étrangers inertes (verre, métal, plastique…)")).toEqual([
      "corps étrangers inertes (verre, métal, plastique…)",
    ]);
  });

  it("découpe bien plusieurs risques distincts séparés par une virgule hors parenthèses", () => {
    expect(tokeniserRisques("blessures, corps étrangers (verre, métal)")).toEqual([
      "blessures",
      "corps étrangers (verre, métal)",
    ]);
  });

  it("ne plante pas sur une parenthèse non fermée (tolérance aux données sales)", () => {
    expect(() => tokeniserRisques("risque (mal formé")).not.toThrow();
  });

  // Le champ combine deux séparateurs. Sans la barre verticale, "blessures|
  // incendie" (111 occurrences réelles) restait un token composé : 320 valeurs
  // distinctes au lieu de 74.
  it("découpe aussi sur la barre verticale", () => {
    expect(tokeniserRisques("blessures|incendie")).toEqual(["blessures", "incendie"]);
    expect(tokeniserRisques("arrêt respiratoire|dommages internes")).toEqual([
      "arrêt respiratoire",
      "dommages internes",
    ]);
  });

  it("combine les deux séparateurs sans casser les parenthèses", () => {
    expect(tokeniserRisques("blessures|corps étrangers (verre, métal), incendie")).toEqual([
      "blessures",
      "corps étrangers (verre, métal)",
      "incendie",
    ]);
  });
});
