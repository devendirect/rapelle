import { describe, expect, it } from "vitest";
import { resoudreStatut } from "../../src/parsing/statut";

describe("resoudreStatut", () => {
  it("priorise le champ structuré quand il est présent", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: "2024-01-02",
      texteLibreFallback: "date de fin de procédure : 16/07/2026",
      presenteDansSource: true,
    });
    expect(resultat).toEqual({ statut: "close", dateFinProcedure: "2024-01-02", resolueDe: "champ_structure" });
  });

  it("bascule sur le repli texte libre quand le champ structuré est absent — cas réel fiche 2026-07-0108", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: null,
      texteLibreFallback: "date de fin de procédure de rappel : vendredi 26 juillet 2026",
      presenteDansSource: true,
    });
    expect(resultat).toEqual({ statut: "close", dateFinProcedure: "2026-07-26", resolueDe: "texte_libre" });
  });

  it("traite une absence explicite de date de fin comme 'en_cours', pas comme une erreur de parsing", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: null,
      texteLibreFallback:
        "il n'y a pas de date limite de fin de procédure, les pièces de rechange seront disponibles pour la durée de vie des produits affectés.",
      presenteDansSource: true,
    });
    expect(resultat).toEqual({ statut: "en_cours", dateFinProcedure: null, resolueDe: "absente" });
  });

  it("statut 'en_cours' par défaut quand aucune information de fin n'est disponible mais la fiche est présente", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: null,
      texteLibreFallback: null,
      presenteDansSource: true,
    });
    expect(resultat).toEqual({ statut: "en_cours", dateFinProcedure: null, resolueDe: "absente" });
  });

  it("statut 'inconnu' quand la fiche a disparu du fichier source sans jamais avoir eu de date de fin — piège n°3", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: null,
      texteLibreFallback: null,
      presenteDansSource: false,
    });
    expect(resultat).toEqual({ statut: "inconnu", dateFinProcedure: null, resolueDe: "absente" });
  });

  it("un texte libre sans mention de fin de procédure ne doit pas produire une fausse date", () => {
    const resultat = resoudreStatut({
      dateFinProcedureStructuree: null,
      texteLibreFallback: "informations sans rapport avec la date de fin",
      presenteDansSource: true,
    });
    expect(resultat.statut).toBe("en_cours");
    expect(resultat.dateFinProcedure).toBeNull();
  });
});
