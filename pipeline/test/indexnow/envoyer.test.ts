import { describe, expect, it } from "vitest";
import { adressesIndexNow, cheminFiche, cleValide } from "../../src/indexnow/envoyer.ts";

describe("IndexNow", () => {
  it("construit l'adresse d'une fiche comme le site", () => {
    expect(cheminFiche("2026-12-0029")).toBe("/rappel/2026-12-0029");
    expect(cheminFiche("sr/03006/26")).toBe("/rappel/sr_03006_26");
  });

  it("ajoute l'accueil et la liste, sans doublon", () => {
    expect(adressesIndexNow(["2026-12-0029", "2026-12-0029", "sr/03006/26"], "https://rappelle.fr")).toEqual([
      "https://rappelle.fr/",
      "https://rappelle.fr/rappels",
      "https://rappelle.fr/rappel/2026-12-0029",
      "https://rappelle.fr/rappel/sr_03006_26",
    ]);
  });

  it("n'envoie rien quand aucune fiche n'a changé", () => {
    expect(adressesIndexNow([], "https://rappelle.fr")).toEqual([]);
  });

  it("vérifie le format de la clé", () => {
    expect(cleValide("3f2a9c4e8b1d4f6a9e0c7b5d2a1f8e3c")).toBe(true);
    expect(cleValide("court")).toBe(false);
    expect(cleValide("cle avec espaces 123")).toBe(false);
  });
});
