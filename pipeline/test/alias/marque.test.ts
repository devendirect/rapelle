import { describe, expect, it } from "vitest";
import { cleMarque, estSansMarque } from "../../src/alias/marque.ts";
import { lireMarques } from "../../src/seed/marques.ts";
import { nomAffichable } from "../../src/triage/nom-affichable.ts";

// Variantes réelles du champ marque_produit.

describe("cleMarque", () => {
  it("regroupe les variantes d'écriture d'une même marque", () => {
    expect(cleMarque("Carrefour Le Marché")).toBe(cleMarque("carrefour le marche"));
    expect(cleMarque("mercedes-benz")).toBe(cleMarque("mercedes- benz"));
    expect(cleMarque("bmw.")).toBe("bmw");
    expect(cleMarque("citroën")).toBe("citroen");
  });

  it("garde & et + qui font partie de certains noms", () => {
    expect(cleMarque("jay&joy")).toBe("jay&joy");
    expect(cleMarque("eco+")).toBe("eco+");
  });
});

describe("estSansMarque", () => {
  it("reconnaît les façons de dire « pas de marque »", () => {
    for (const v of ["sans marque", "Sans Marque", "/", "-", "pas de marque", "neutre", "toutes marques"]) {
      expect(estSansMarque(v)).toBe(true);
    }
    expect(estSansMarque("sans marque vendu au rayon stand avec service")).toBe(true);
  });

  it("ne confond pas une vraie marque", () => {
    expect(estSansMarque("adelie")).toBe(false);
    expect(estSansMarque("sans gluten bio")).toBe(false);
  });
});

describe("nomAffichable", () => {
  it("met des majuscules aux mots, pas aux petits mots", () => {
    expect(nomAffichable("charcuterie de la thur")).toBe("Charcuterie de la Thur");
    expect(nomAffichable("mercedes-benz")).toBe("Mercedes-Benz");
  });

  it("met en capitales un sigle sans voyelle", () => {
    expect(nomAffichable("bmw")).toBe("BMW");
    expect(nomAffichable("ds automobiles")).toBe("DS Automobiles");
  });
});

describe("lireMarques", () => {
  it("lit le fichier curé et ignore commentaires et décomptes", () => {
    const texte = "# entête\nvw\tVolkswagen\tvolkswagen\t\t# 72\nmarque repere\tMarque Repère\tmarque-repere\tleclerc\n\n";
    expect(lireMarques(texte)).toEqual([
      { cle: "vw", nom: "Volkswagen", slug: "volkswagen", enseigneSlug: null },
      { cle: "marque repere", nom: "Marque Repère", slug: "marque-repere", enseigneSlug: "leclerc" },
    ]);
  });

  it("refuse une ligne incomplète", () => {
    expect(() => lireMarques("vw\tVolkswagen")).toThrow(/incomplète/);
  });

  it("lit le fichier versionné sans erreur", async () => {
    const { readFileSync } = await import("node:fs");
    const lignes = lireMarques(readFileSync(new URL("../../src/seed/marques.tsv", import.meta.url), "utf8"));
    expect(lignes.length).toBeGreaterThan(500);
    expect(new Set(lignes.map((l) => l.cle)).size).toBe(lignes.length);
  });
});
