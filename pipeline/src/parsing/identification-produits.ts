import { estDateIsoValide } from "./date-iso.ts";
import { analyserGtin, estCandidatGtin } from "./gtin.ts";

// Piège n°1 : seuls 44,2 % des fiches suivent une structure de blocs
// régulière (vérifié sur le fichier réel). Le classificateur ne se fie
// jamais à la position d'un token — chaque token est typé indépendamment,
// puis les blocs délimités par '|' sont agrégés.

export interface ProduitIdentifie {
  gtinBrut: string | null;
  gtin14: string | null;
  gtinValide: boolean;
  lot: string | null;
  dateLimite: string | null;
  /** Fin d'une fourchette de dates limites (« du 06/11 au 15/11 »), format structuré seulement. */
  dateLimiteFin: string | null;
  typeDate: string | null;
  /** Code non GTIN cité à la place du code-barres (période de fabrication d'un véhicule, référence interne). */
  reference: string | null;
}

type TypeToken = "gtin" | "date_iso" | "libelle_type_date" | "reste";

interface TokenClassifie {
  brut: string;
  type: TypeToken;
}

// Les 3 libellés dominants observés (>800 occurrences chacun sur 18 276
// fiches). Au-delà, 104 variantes textuelles existent dans la longue traîne
// (ex. "date de fabrication : 13/06/22 + 14/06/22 + 15/06/22") — elles ne
// sont volontairement pas reconnues ici et retombent en "reste".
const LIBELLES_TYPE_DATE_CONNUS = new Set([
  "date de durabilité minimale",
  "date limite de consommation",
  "date de consommation recommandée",
]);

// Heuristique pour distinguer un numéro de lot ("5175n", "v028") d'une
// phrase descriptive pure ("vehicles manufactured between 5/4/2016 and
// 24/8/2017") : un lot est court et sans ponctuation de phrase.
const SEUIL_LONGUEUR_LOT = 40;
const SEUIL_MOTS_LOT = 6;

function ressembleAUnLot(texte: string): boolean {
  if (texte.length === 0 || texte.length > SEUIL_LONGUEUR_LOT) return false;
  return texte.split(/\s+/).length <= SEUIL_MOTS_LOT;
}

function classifierToken(tokenBrut: string): TokenClassifie {
  const token = tokenBrut.trim();
  if (estCandidatGtin(token)) return { brut: token, type: "gtin" };
  // Une date de forme ISO mais inexistante au calendrier ("2021-13-45") n'est
  // pas classée comme date : elle retombe en "reste" plutôt que de provoquer
  // un échec d'insertion sur produit_rappele.date_limite.
  if (estDateIsoValide(token)) return { brut: token, type: "date_iso" };
  if (LIBELLES_TYPE_DATE_CONNUS.has(token.toLowerCase())) {
    return { brut: token, type: "libelle_type_date" };
  }
  return { brut: token, type: "reste" };
}

// Un '|' marque le début d'un nouveau produit (bloc) — soit comme token à
// part entière (["...", "|", "l0240", ...]), soit collé au token suivant
// (["...", "|l0240", ...]) : les deux formes coexistent dans la source
// (respectivement ~1 800 et ~12 000 occurrences constatées). Sans aucun '|'
// dans le tableau, celui-ci ne forme qu'un seul bloc implicite.
function decouperEnBlocs(tokens: readonly string[]): string[][] {
  const blocs: string[][] = [];
  let courant: string[] = [];
  for (const token of tokens) {
    if (token.startsWith("|")) {
      if (courant.length > 0) blocs.push(courant);
      courant = [];
      const reste = token.slice(1);
      if (reste.length > 0) courant.push(reste);
    } else {
      courant.push(token);
    }
  }
  if (courant.length > 0) blocs.push(courant);
  return blocs;
}

// Un bloc = une ligne produit_rappele, sauf s'il contient plusieurs GTIN
// valides (variantes de conditionnement d'un même rappel) : dans ce cas,
// une ligne par GTIN valide, partageant le lot/date/type_date du bloc.
// Un bloc sans code, sans date et sans lot identifiable (texte descriptif
// pur) ne produit aucune ligne — l'information reste dans le payload brut.
function extraireProduitsDuBloc(bloc: readonly string[]): ProduitIdentifie[] {
  const classifies = bloc.map(classifierToken);
  const codes = classifies.filter((c) => c.type === "gtin");
  const dates = classifies.filter((c) => c.type === "date_iso");
  const libellesTypeDate = classifies.filter((c) => c.type === "libelle_type_date");
  const restes = classifies.filter((c) => c.type === "reste").map((c) => c.brut);

  const dateLimite = dates[0]?.brut ?? null;
  const typeDate = libellesTypeDate[0]?.brut ?? null;
  const lot = restes.find(ressembleAUnLot) ?? null;

  if (codes.length === 0) {
    if (!dateLimite && !typeDate && !lot) return [];
    return [{ gtinBrut: null, gtin14: null, gtinValide: false, lot, dateLimite, dateLimiteFin: null, typeDate, reference: null }];
  }

  return codes.map((code) => {
    // estCandidatGtin a déjà validé le format ; analyserGtin ne peut pas
    // renvoyer null ici.
    const analyse = analyserGtin(code.brut)!;
    return {
      gtinBrut: analyse.code,
      gtin14: analyse.gtin14,
      gtinValide: analyse.valide,
      lot,
      dateLimite,
      dateLimiteFin: null,
      typeDate,
      reference: null,
    };
  });
}

// Format observé depuis 2026 : une chaîne par produit, champs séparés par
// '$' — « code$lot$type de date$date$date de fin ». Mesuré sur le fichier
// réel : 35 786 blocs sur 35 812 ont exactement ces 5 champs. Le second champ
// date, quand il est rempli, borne une fourchette de dates limites. L'ancien
// analyseur (tokens et '|') ne reconnaissait aucun GTIN dans ce format.
const TYPES_DATE_SANS_OBJET = new Set(["", "non concerné", "undefined"]);

function extraireProduitStructure(chaine: string): ProduitIdentifie[] {
  const [codeBrut = "", lotBrut = "", typeBrut = "", date1 = "", date2 = ""] = chaine.split("$").map((c) => c.trim());
  const lot = lotBrut.length > 0 ? lotBrut : null;
  const typeDate = TYPES_DATE_SANS_OBJET.has(typeBrut.toLowerCase()) ? null : typeBrut;
  const dateLimite = estDateIsoValide(date1) ? date1 : null;
  const dateLimiteFin = estDateIsoValide(date2) && date2 !== date1 ? date2 : null;

  if (estCandidatGtin(codeBrut)) {
    const analyse = analyserGtin(codeBrut)!;
    return [
      { gtinBrut: analyse.code, gtin14: analyse.gtin14, gtinValide: analyse.valide, lot, dateLimite, dateLimiteFin, typeDate, reference: null },
    ];
  }

  const reference = codeBrut.length > 0 ? codeBrut : null;
  if (!reference && !lot && !dateLimite && !typeDate) return [];
  return [{ gtinBrut: null, gtin14: null, gtinValide: false, lot, dateLimite, dateLimiteFin, typeDate, reference }];
}

export function analyserIdentificationProduits(tokens: readonly string[]): ProduitIdentifie[] {
  // Les deux formats ne cohabitent pas dans une même fiche : la présence d'un
  // '$' signale le format structuré (une chaîne = un produit).
  if (tokens.some((t) => t.includes("$"))) return tokens.flatMap(extraireProduitStructure);
  return decouperEnBlocs(tokens).flatMap(extraireProduitsDuBloc);
}
