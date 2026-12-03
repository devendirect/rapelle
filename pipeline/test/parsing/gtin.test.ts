import { describe, expect, it } from "vitest";
import { analyserGtin, estCandidatGtin } from "../../src/parsing/gtin.ts";

describe("analyserGtin", () => {
  it("valide un EAN-13 réel extrait de la source", () => {
    // Cas réel du brief : ["3701002416628", "5175n", ...]
    const resultat = analyserGtin("3701002416628");
    expect(resultat?.valide).toBe(true);
    expect(resultat?.longueur).toBe(13);
    expect(resultat?.gtin14).toBe("03701002416628");
  });

  it("détecte un code fictif invalide (clé de contrôle incorrecte)", () => {
    // Exemple réel cité par l'utilisateur : code fictif largement utilisé.
    const resultat = analyserGtin("1111111111151");
    expect(resultat).not.toBeNull();
    expect(resultat?.valide).toBe(false);
    expect(resultat?.gtin14).toBeNull();
  });

  it("rejette les longueurs hors GS1 (ni EAN-8, GTIN-12, EAN-13, GTIN-14)", () => {
    expect(analyserGtin("12345")).toBeNull(); // 5 chiffres
    expect(analyserGtin("123456789")).toBeNull(); // 9 chiffres
  });

  it("rejette le texte non numérique (ex. un lot comme '5175n')", () => {
    expect(estCandidatGtin("5175n")).toBe(false);
    expect(analyserGtin("5175n")).toBeNull();
  });

  it("ignore les espaces internes avant validation", () => {
    const resultat = analyserGtin("370 100 241 6628");
    expect(resultat?.valide).toBe(true);
  });

  it("pad correctement un GTIN-8/12/13 valide à 14 chiffres", () => {
    // EAN-8 valide connu (norme GS1) : 40170725
    const resultat = analyserGtin("40170725");
    expect(resultat?.longueur).toBe(8);
    expect(resultat?.valide).toBe(true);
    expect(resultat?.gtin14).toBe("00000040170725");
  });
});
