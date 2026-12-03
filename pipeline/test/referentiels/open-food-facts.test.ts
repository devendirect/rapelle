import { describe, expect, it } from "vitest";
import { codeDeLaLigne, gtinOff, imageDeFace, lireProduit } from "../../src/referentiels/open-food-facts.ts";

describe("Open Food Facts", () => {
  it("ramène les codes-barres sur 14 chiffres", () => {
    expect(gtinOff("3017620422003")).toBe("03017620422003");
    expect(gtinOff("0000000000000")).toBeNull();
    expect(gtinOff("abc")).toBeNull();
    expect(gtinOff(3017620422003)).toBeNull();
  });

  it("lit le code d'une ligne sans analyser le JSON", () => {
    expect(codeDeLaLigne('{"_id":"x","code":"3017620422003","product_name":"Nutella"}')).toBe("03017620422003");
    expect(codeDeLaLigne('{"product_name":"sans code"}')).toBeNull();
  });

  it("reconstruit l'adresse de la photo de face", () => {
    expect(imageDeFace({ code: "3017620422003", images: { front_fr: { rev: "12" } } })).toBe(
      "https://images.openfoodfacts.org/images/products/301/762/042/2003/front_fr.12.400.jpg",
    );
    expect(imageDeFace({ code: "12345678", images: { front_en: { rev: 3 } } })).toBe(
      "https://images.openfoodfacts.org/images/products/12345678/front_en.3.400.jpg",
    );
    expect(imageDeFace({ code: "3017620422003", image_front_small_url: "https://images.openfoodfacts.org/x/front_fr.4.200.jpg" })).toBe(
      "https://images.openfoodfacts.org/x/front_fr.4.400.jpg",
    );
    expect(imageDeFace({ code: "3017620422003" })).toBeNull();
  });

  it("lit le format actuel des images (images.selected.front)", () => {
    expect(imageDeFace({ code: "0000101209159", images: { selected: { front: { fr: { rev: "4", imgid: "1" } } } } })).toBe(
      "https://images.openfoodfacts.org/images/products/000/010/120/9159/front_fr.4.400.jpg",
    );
    expect(imageDeFace({ code: "3017620422003", images: { selected: { front: { de: { rev: 7 } } } } })).toBe(
      "https://images.openfoodfacts.org/images/products/301/762/042/2003/front_de.7.400.jpg",
    );
    expect(imageDeFace({ code: "3017620422003", images: { selected: { ingredients: {} } } })).toBeNull();
  });

  it("préfère les textes en français et garde la première marque", () => {
    expect(
      lireProduit({ code: "3017620422003", product_name: "Hazelnut spread", product_name_fr: "Pâte à tartiner", brands: "Ferrero, Nutella" }),
    ).toMatchObject({ gtin: "03017620422003", nom: "Pâte à tartiner", marque: "Ferrero" });
  });
});
