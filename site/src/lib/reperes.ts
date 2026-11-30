// « Suis-je concerné ? » : traduit les produits d'une fiche en repères à
// comparer avec l'emballage (code-barres, lot, date limite, numéro de série).
// Chaque cas difficile de la source a sa forme : tous les lots, liste jointe,
// début de numéro, plage, période, plusieurs produits, code du magasin.
import { dateEmballage } from "./format.ts";
import type { Produit } from "./requetes.ts";

export interface Valeur {
  texte: string;
  precision?: string;
}

export interface Repere {
  libelle: string;
  valeurs: Valeur[];
  /** Repère à cocher ; sinon simple information (« tous les lots »). */
  aCocher: boolean;
  /** EAN-13 à dessiner. */
  ean?: string;
  lien?: { href: string; texte: string };
}

export interface ReperesFiche {
  reperes: Repere[];
  depart: string;
  concerne: string;
  aide: string;
}

const MAX_VALEURS = 6;

const unique = <T,>(valeurs: T[]) => [...new Set(valeurs)];

/** GTIN-14 → EAN-13 affichable quand c'en est un. */
function codeAffiche(gtin: string): string {
  return gtin.length === 14 && gtin.startsWith("0") ? gtin.slice(1) : gtin;
}

function plusieurs(libelle: string, n: number): string {
  return n > 1 ? `${libelle}, l'un des ${n}` : libelle;
}

function limiter(valeurs: Valeur[]): Valeur[] {
  if (valeurs.length <= MAX_VALEURS) return valeurs;
  return [...valeurs.slice(0, MAX_VALEURS - 1), { texte: `et ${valeurs.length - MAX_VALEURS + 1} autres` }];
}

const LIBELLES_DATE: Record<string, string> = {
  "date limite de consommation": "À consommer jusqu'au",
  "date de durabilité minimale": "À consommer de préférence avant le",
  "date de consommation recommandée": "À consommer de préférence avant le",
};

export function construireReperes(
  produits: Produit[],
  options: { plagesVin: string[] | null; lienListe: string | null },
): ReperesFiche {
  const reperes: Repere[] = [];
  const aides: string[] = [];

  // ---------------------------------------------------------------- code-barres
  const codes = unique(produits.flatMap((p) => (p.gtin ? [codeAffiche(p.gtin)] : [])));
  const codeMagasin = produits.some((p) => p.gtinMagasin);
  if (codes.length > 0) {
    reperes.push({
      libelle: plusieurs(codeMagasin ? "Code-barres du magasin" : "Code-barres", codes.length),
      valeurs: limiter(codes.map((texte) => ({ texte }))),
      aCocher: true,
      ...(codes.length === 1 && /^\d{13}$/.test(codes[0]!) ? { ean: codes[0]! } : {}),
    });
    if (codeMagasin) aides.push("Un code-barres qui commence par 2 est propre au magasin : il est imprimé sur l'étiquette de prix.");
  }

  // ---------------------------------------------------------------- lot
  const types = new Set(produits.map((p) => p.typeLot));
  const motifs = (type: string) => unique(produits.filter((p) => p.typeLot === type).flatMap((p) => p.lotMotifs ?? []));
  let lotListe = false;
  let tousLesLots = false;

  if (types.has("precis")) {
    const lots = motifs("precis");
    reperes.push({ libelle: plusieurs("Numéro de lot", lots.length), valeurs: limiter(lots.map((texte) => ({ texte }))), aCocher: true });
    aides.push("Si le lot ou la date diffèrent, votre produit n'est pas concerné.");
  } else if (types.has("prefixe")) {
    const debuts = motifs("prefixe");
    reperes.push({
      libelle: "Numéro de lot, seul le début compte",
      valeurs: debuts.map((texte) => ({ texte, precision: "suivi d'autres caractères" })),
      aCocher: true,
    });
    aides.push(`Un lot qui commence par ${debuts.join(" ou ")} est concerné, quels que soient les caractères suivants.`);
  } else if (types.has("suffixe")) {
    reperes.push({
      libelle: "Numéro de lot, seule la fin compte",
      valeurs: motifs("suffixe").map((texte) => ({ texte, precision: "précédé d'autres caractères" })),
      aCocher: true,
    });
  } else if (types.has("plage")) {
    const plage = produits.find((p) => p.typeLot === "plage")?.lotMotifs ?? [];
    reperes.push({ libelle: "Numéro de lot, compris entre", valeurs: [{ texte: `${plage[0] ?? "?"} et ${plage[1] ?? "?"}` }], aCocher: true });
  } else if (types.has("liste")) {
    lotListe = true;
    reperes.push({
      libelle: "Numéro de lot",
      valeurs: [],
      aCocher: false,
      ...(options.lienListe ? { lien: { href: options.lienListe, texte: "Voir la liste officielle des lots (PDF)" } } : {}),
    });
  } else if (types.has("tous")) {
    tousLesLots = true;
    reperes.push({ libelle: "Numéro de lot", valeurs: [{ texte: "Tous les lots sont concernés" }], aCocher: false });
  }

  // ---------------------------------------------------------------- période (véhicules, ventes datées)
  const periodes = unique(
    produits.flatMap((p) => (p.periodeDebut && p.periodeFin ? [`${dateEmballage(p.periodeDebut)} au ${dateEmballage(p.periodeFin)}`] : [])),
  );
  if (periodes.length > 0) {
    reperes.push({ libelle: plusieurs("Période indiquée sur la fiche", periodes.length), valeurs: limiter(periodes.map((texte) => ({ texte }))), aCocher: true });
  }

  // ---------------------------------------------------------------- date limite
  const datees = produits.filter((p) => p.dateLimite);
  const dates = unique(datees.map((p) => (p.dateLimiteFin ? `du ${dateEmballage(p.dateLimite!)} au ${dateEmballage(p.dateLimiteFin)}` : dateEmballage(p.dateLimite!))));
  if (dates.length > 0) {
    const type = datees.map((p) => p.typeDate?.toLowerCase() ?? "").find((t) => LIBELLES_DATE[t]) ?? "";
    reperes.push({
      libelle: plusieurs(LIBELLES_DATE[type] ?? "Date limite", dates.length).replace(" le, l'un", ", l'une").replace("jusqu'au, l'un", "jusqu'au, l'une"),
      valeurs: limiter(dates.map((texte) => ({ texte }))),
      aCocher: true,
    });
  }

  // ---------------------------------------------------------------- numéro de série
  const vin = options.plagesVin ?? [];
  if (vin.length > 0) {
    reperes.push({
      libelle: vin.length > 1 ? "Numéro de série (VIN), dans l'une de ces plages" : "Numéro de série (VIN), entre",
      valeurs: vin.map((plage) => {
        const [debut, fin] = plage.split("-");
        return { texte: `${debut} et ${fin}` };
      }),
      aCocher: true,
    });
    aides.push("Le numéro de série (VIN) est sur votre carte grise, rubrique E. Seul le constructeur peut confirmer qu'un véhicule est concerné.");
  }

  const aCocher = reperes.filter((r) => r.aCocher).length;
  let depart = "Cochez chaque repère identique à ce qui est imprimé sur l'emballage.";
  let concerne = `Les ${aCocher} repères sont identiques : votre produit est concerné. Suivez la rubrique 2.`;
  if (vin.length > 0) {
    depart = "Comparez avec votre carte grise et le carnet du véhicule.";
    concerne = "Votre véhicule semble concerné : contactez un concessionnaire de la marque avec votre numéro de série.";
  } else if (lotListe) {
    depart = "Cochez les repères identiques, puis cherchez votre lot dans la liste officielle.";
    concerne = "Repères identiques : vérifiez votre lot dans la liste officielle avant de conclure.";
    aides.push("Si votre lot n'est pas dans la liste officielle, votre produit n'est pas concerné.");
  } else if (tousLesLots) {
    depart = "Tous les lots sont concernés : seuls les repères ci-dessus comptent.";
  }
  if (aCocher === 1) concerne = concerne.replace(`Les 1 repères sont identiques`, "Le repère est identique");

  return { reperes, depart, concerne, aide: aides.join(" ") };
}
