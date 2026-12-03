import { describe, expect, it } from "vitest";
import { hasherPayload } from "../../src/ingest/hash.ts";

// La stabilité de ce hash est l'hypothèse qui fonde toute la détection de
// modification (piège n°4) : un hash instable produirait un snapshot par run
// pour des fiches inchangées, et polluerait l'historique — l'actif du projet.
describe("hasherPayload", () => {
  it("produit un hash sha256 hexadécimal de 64 caractères", () => {
    expect(hasherPayload({ a: 1 })).toMatch(/^[0-9a-f]{64}$/);
  });

  it("est insensible à l'ordre des clés", () => {
    const a = hasherPayload({ numero_fiche: "x", numero_version: 1, libelle: "test" });
    const b = hasherPayload({ libelle: "test", numero_version: 1, numero_fiche: "x" });
    expect(a).toBe(b);
  });

  it("est insensible à l'ordre des clés imbriquées", () => {
    const a = hasherPayload({ o: { x: 1, y: 2 }, l: [{ p: 1, q: 2 }] });
    const b = hasherPayload({ o: { y: 2, x: 1 }, l: [{ q: 2, p: 1 }] });
    expect(a).toBe(b);
  });

  it("reste sensible à l'ordre des éléments d'un tableau", () => {
    // identification_produits est positionnel : une permutation change le sens.
    expect(hasherPayload({ l: ["a", "b"] })).not.toBe(hasherPayload({ l: ["b", "a"] }));
  });

  it("change dès qu'une valeur change, même sur un champ non normalisé", () => {
    const avant = hasherPayload({ numero_fiche: "x", motif_rappel: "motif initial" });
    const apres = hasherPayload({ numero_fiche: "x", motif_rappel: "motif corrigé" });
    expect(avant).not.toBe(apres);
  });

  it("distingue null, absence de clé et chaîne vide", () => {
    const avecNull = hasherPayload({ a: 1, b: null });
    const sansCle = hasherPayload({ a: 1 });
    const chaineVide = hasherPayload({ a: 1, b: "" });
    expect(new Set([avecNull, sansCle, chaineVide]).size).toBe(3);
  });
});
