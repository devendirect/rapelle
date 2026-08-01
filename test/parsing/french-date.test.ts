import { describe, expect, it } from "vitest";
import { parserDateFrancaiseEnToutesLettres, parserDateNumeriqueFrancaise } from "../../src/parsing/french-date";

describe("parserDateNumeriqueFrancaise", () => {
  it("parse dd/mm/yyyy", () => {
    expect(parserDateNumeriqueFrancaise("16/07/2026")).toBe("2026-07-16");
  });

  it("parse dd/mm/yy en supposant les années 2000", () => {
    expect(parserDateNumeriqueFrancaise("16/07/26")).toBe("2026-07-16");
  });

  it("rejette un format non numérique", () => {
    expect(parserDateNumeriqueFrancaise("vendredi 26 juillet 2026")).toBeNull();
  });
});

describe("parserDateFrancaiseEnToutesLettres", () => {
  it("parse avec jour de semaine (cas réel de la fiche 2026-07-0108)", () => {
    expect(parserDateFrancaiseEnToutesLettres("vendredi 26 juillet 2026")).toBe("2026-07-26");
  });

  it("parse sans jour de semaine", () => {
    expect(parserDateFrancaiseEnToutesLettres("30 septembre 2026")).toBe("2026-09-30");
  });

  it("gère les mois accentués et non accentués", () => {
    expect(parserDateFrancaiseEnToutesLettres("1 août 2026")).toBe("2026-08-01");
    expect(parserDateFrancaiseEnToutesLettres("1 aout 2026")).toBe("2026-08-01");
  });

  it("rejette un texte qui n'est pas une date", () => {
    expect(parserDateFrancaiseEnToutesLettres("les pièces de rechange seront disponibles")).toBeNull();
  });
});
