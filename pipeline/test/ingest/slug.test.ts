import { describe, expect, it } from "vitest";
import { slugifier } from "../../src/ingest/slug.ts";

describe("slugifier", () => {
  it("retire les accents et met en minuscules", () => {
    expect(slugifier("Équipements de communication")).toBe("equipements-de-communication");
    expect(slugifier("Bébés-enfants (hors alimentaire)")).toBe("bebes-enfants-hors-alimentaire");
  });

  it("compacte la ponctuation en un seul tiret", () => {
    expect(slugifier("Système U & Cie / test")).toBe("systeme-u-cie-test");
  });

  it("ne laisse pas de tiret en tête ni en fin", () => {
    expect(slugifier("  (alimentation)  ")).toBe("alimentation");
  });

  it("est stable : slugifier un slug ne le change pas", () => {
    const slug = slugifier("Automobiles et moyens de déplacement");
    expect(slugifier(slug)).toBe(slug);
  });

  it("distingue les 10 catégories réelles sans collision", () => {
    const categories = [
      "automobiles et moyens de déplacement",
      "maison-habitat",
      "vêtements, mode, epi",
      "alimentation",
      "bébés-enfants (hors alimentaire)",
      "hygiène-beauté",
      "appareils électriques, outils",
      "autres",
      "sports-loisirs",
      "equipements de communication",
    ];
    expect(new Set(categories.map(slugifier)).size).toBe(categories.length);
  });
});
