import { describe, expect, it } from "vitest";
import { creerRattacheur, decouperLigne, normaliserEnseigne } from "../../src/referentiels/magasins.ts";

const ENSEIGNES = [
  { id: 1, slug: "carrefour", nom: "Carrefour", alias: ["carrefour market"] },
  { id: 2, slug: "leclerc", nom: "E.Leclerc", alias: ["e leclerc"] },
  { id: 3, slug: "intermarche", nom: "Intermarché", alias: [] },
  { id: 4, slug: "systeme-u", nom: "Magasins U", alias: [] },
  { id: 5, slug: "grand-frais", nom: "Grand Frais", alias: [] },
  { id: 6, slug: "b-et-m", nom: "B&M", alias: [] },
  { id: 7, slug: "g20", nom: "G20", alias: [] },
];

describe("creerRattacheur", () => {
  const rattacher = creerRattacheur(ENSEIGNES);

  it("rattache l'enseigne exacte et ses formats", () => {
    expect(rattacher("Carrefour")).toBe(1);
    expect(rattacher("Carrefour City")).toBe(1);
    expect(rattacher("Intermarché Super")).toBe(3);
    expect(rattacher("Centre Commercial E.Leclerc")).toBe(2);
    expect(rattacher("Grand Frais")).toBe(5);
    expect(rattacher("B&M")).toBe(6);
    expect(rattacher("G20")).toBe(7);
  });

  it("rattache les magasins U à Magasins U", () => {
    expect(rattacher("Super U")).toBe(4);
    expect(rattacher("U Express")).toBe(4);
    expect(rattacher("Utile")).toBe(4);
  });

  it("écarte les drives, les stations et les noms inconnus", () => {
    expect(rattacher("E.Leclerc Drive")).toBeNull();
    expect(rattacher("Station Carrefour")).toBeNull();
    expect(rattacher("Boucherie du Marché")).toBeNull();
    expect(rattacher("")).toBeNull();
  });

  it("n'emploie pas une clé courte en préfixe", () => {
    expect(rattacher("G20 Club")).toBeNull();
  });
});

describe("decouperLigne", () => {
  it("gère les guillemets et les séparateurs dans un champ", () => {
    expect(decouperLigne('1.2;44.8;node/1;supermarket;"Chez ""Jo""; et fils";Lidl')).toEqual([
      "1.2",
      "44.8",
      "node/1",
      "supermarket",
      'Chez "Jo"; et fils',
      "Lidl",
    ]);
  });
});

describe("normaliserEnseigne", () => {
  it("retire accents, ponctuation et esperluette", () => {
    expect(normaliserEnseigne("Intermarché Super")).toBe("intermarche super");
    expect(normaliserEnseigne("E.Leclerc")).toBe("e leclerc");
    expect(normaliserEnseigne("B&M")).toBe("b et m");
  });
});
