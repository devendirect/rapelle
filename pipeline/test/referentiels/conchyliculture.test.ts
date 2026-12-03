import { describe, expect, it } from "vitest";
import { lireZones, normaliserNomZone, simplifierAnneau } from "../../src/referentiels/conchyliculture.ts";

describe("zones conchylicoles", () => {
  it("simplifie un contour en gardant ses angles", () => {
    // Carré dont chaque côté porte des points intermédiaires alignés.
    const carre: [number, number][] = [
      [0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5], [0, 0],
    ];
    expect(simplifierAnneau(carre, 0.01)).toEqual([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]);
  });

  it("garde au moins quatre points", () => {
    const presquePlat: [number, number][] = [[0, 0], [1, 0.000001], [2, 0], [1, -0.000001], [0, 0]];
    expect(simplifierAnneau(presquePlat, 0.1).length).toBeGreaterThanOrEqual(4);
  });

  it("normalise les noms", () => {
    expect(normaliserNomZone("Rivière D'Étel - Beg Er Vil")).toBe("riviere d etel beg er vil");
  });

  it("lit les zones du Sandre", () => {
    const [z] = lireZones({
      features: [
        {
          properties: { CdZCY: "13.06.01", LbZCY: "Anse De Carteau Sud", DepAdmiZCY: "13", ValClasGP1: "A", ValClasGP2: "B", ValClasGP3: "B", URLTexteReglem: "" },
          geometry: { type: "Polygon", coordinates: [[[4.8, 43.3], [4.9, 43.3], [4.9, 43.4], [4.8, 43.3]]] },
        },
      ],
    });
    expect(z).toMatchObject({ code: "13.06.01", nomNormalise: "anse de carteau sud", departement: "13", classements: ["A", "B", "B"], arreteUrl: null });
  });
});
