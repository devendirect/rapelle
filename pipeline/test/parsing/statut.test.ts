import { describe, expect, it } from "vitest";
import { resoudreStatut } from "../../src/parsing/statut.ts";

const AUJOURDHUI = "2026-08-01";

describe("resoudreStatut", () => {
  it("priorise le champ structuré quand il est présent", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: "2024-01-02",
      texteLibreFallback: "date de fin de procédure : 16/07/2026",
      presenteDansSource: true,
      dateObservation: AUJOURDHUI,
    });
    expect(resultat).toEqual({ statut: "close", dateFinProcedure: "2024-01-02", resolueDe: "champ_structure" });
  });

  it("bascule sur le repli texte libre quand le champ structuré est absent — cas réel fiche 2026-07-0108", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: null,
      texteLibreFallback: "date de fin de procédure de rappel : vendredi 26 juillet 2026",
      presenteDansSource: true,
      dateObservation: AUJOURDHUI,
    });
    expect(resultat).toEqual({ statut: "close", dateFinProcedure: "2026-07-26", resolueDe: "texte_libre" });
  });

  it("traite une absence explicite de date de fin comme 'en_cours', pas comme une erreur de parsing", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: null,
      texteLibreFallback:
        "il n'y a pas de date limite de fin de procédure, les pièces de rechange seront disponibles pour la durée de vie des produits affectés.",
      presenteDansSource: true,
      dateObservation: AUJOURDHUI,
    });
    expect(resultat).toEqual({ statut: "en_cours", dateFinProcedure: null, resolueDe: "absente" });
  });

  it("statut 'en_cours' par défaut quand aucune information de fin n'est disponible mais la fiche est présente", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: null,
      texteLibreFallback: null,
      presenteDansSource: true,
      dateObservation: AUJOURDHUI,
    });
    expect(resultat).toEqual({ statut: "en_cours", dateFinProcedure: null, resolueDe: "absente" });
  });

  it("statut 'inconnu' quand la fiche a disparu du fichier source sans jamais avoir eu de date de fin — piège n°3", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: null,
      texteLibreFallback: null,
      presenteDansSource: false,
      dateObservation: AUJOURDHUI,
    });
    expect(resultat).toEqual({ statut: "inconnu", dateFinProcedure: null, resolueDe: "absente" });
  });

  it("un texte libre sans mention de fin de procédure ne doit pas produire une fausse date", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: null,
      texteLibreFallback: "informations sans rapport avec la date de fin",
      presenteDansSource: true,
      dateObservation: AUJOURDHUI,
    });
    expect(resultat.statut).toBe("en_cours");
    expect(resultat.dateFinProcedure).toBeNull();
  });

  // P0-1 : 237 fiches du fichier réel portent une date de fin postérieure au
  // 2026-08-01 et étaient présentées comme closes à tort.
  it("reste 'en_cours' quand la date de fin structurée est dans le futur", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: "2027-03-15",
      texteLibreFallback: null,
      presenteDansSource: true,
      dateObservation: AUJOURDHUI,
    });
    expect(resultat.statut).toBe("en_cours");
    // La date reste exposée : une clôture programmée est une information utile.
    expect(resultat.dateFinProcedure).toBe("2027-03-15");
    expect(resultat.resolueDe).toBe("champ_structure");
  });

  it("reste 'en_cours' quand la date de fin issue du texte libre est dans le futur", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: null,
      texteLibreFallback: "date de fin de procédure de rappel : mercredi 30 septembre 2026",
      presenteDansSource: true,
      dateObservation: AUJOURDHUI,
    });
    expect(resultat.statut).toBe("en_cours");
    expect(resultat.dateFinProcedure).toBe("2026-09-30");
  });

  it("le jour même de la fin, la procédure est encore 'en_cours' (bascule le lendemain)", () => {
    const leJourMeme = resoudreStatut({
      dateFinProcedureStructuree: AUJOURDHUI,
      texteLibreFallback: null,
      presenteDansSource: true,
      dateObservation: AUJOURDHUI,
    });
    expect(leJourMeme.statut).toBe("en_cours");

    const leLendemain = resoudreStatut({
      dateFinProcedureStructuree: AUJOURDHUI,
      texteLibreFallback: null,
      presenteDansSource: true,
      dateObservation: "2026-08-02",
    });
    expect(leLendemain.statut).toBe("close");
  });
});
