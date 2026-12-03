import { describe, expect, it } from "vitest";
import type { MoteurAlias } from "../../src/alias/engine.ts";
import { mentionneUneListeJointe, resoudreEnseignes } from "../../src/alias/enseigne.ts";

// Moteur minimal : E.Leclerc = 1, Carrefour = 2. Cas tirés du champ distributeurs réel.
function moteur(): MoteurAlias {
  return {
    empreinte: "test",
    marques: new Map(),
    enseignes: new Map([
      ["leclerc", 1],
      ["e.leclerc", 1],
      ["carrefour", 2],
    ]),
    risques: new Map(),
    zones: new Map(),
    motifsEnseigne: [
      ["leclerc", 1],
      ["carrefour", 2],
    ],
    fileTriage: new Map(),
  };
}

describe("resoudreEnseignes", () => {
  it("garde le point de vente précis, pas le simple nom d'enseigne", () => {
    expect(resoudreEnseignes(moteur(), "e leclerc ares, carrefour")).toEqual([
      { enseigneId: 1, pointsDeVente: ["e leclerc ares"] },
      { enseigneId: 2, pointsDeVente: [] },
    ]);
  });

  it("regroupe plusieurs magasins d'une même enseigne", () => {
    const [leclerc] = resoudreEnseignes(moteur(), "e. leclerc hennebont, leclerc montval sur loir");
    expect(leclerc).toEqual({ enseigneId: 1, pointsDeVente: ["e. leclerc hennebont", "leclerc montval sur loir"] });
  });

  it("n'envoie en triage ni un renvoi vers une liste, ni un pays d'export", () => {
    const m = moteur();
    expect(resoudreEnseignes(m, "voir liste des points de vente, belgique, aucun")).toEqual([]);
    expect(m.fileTriage.size).toBe(0);
  });

  it("envoie une valeur inconnue en triage", () => {
    const m = moteur();
    resoudreEnseignes(m, "glaciers moustache");
    expect([...m.fileTriage.keys()]).toEqual(["enseigne\nglaciers moustache"]);
  });
});

describe("mentionneUneListeJointe", () => {
  it("repère un renvoi vers une liste de magasins", () => {
    expect(mentionneUneListeJointe("voir liste des magasins concernés")).toBe(true);
    expect(mentionneUneListeJointe("cf liste points de vente")).toBe(true);
    expect(mentionneUneListeJointe("voir pdf joint")).toBe(true);
  });

  it("ne se déclenche pas sur un simple nom de magasin", () => {
    expect(mentionneUneListeJointe("e leclerc ares")).toBe(false);
    expect(mentionneUneListeJointe(null)).toBe(false);
  });
});
