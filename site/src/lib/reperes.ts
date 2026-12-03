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

/** Comment comparer ce que la personne lit sur son emballage avec la fiche. */
export interface Verif {
  genre: "code" | "lot" | "date" | "texte";
  /** egal : identique (ou contenu dans un marquage plus long) ; debut / fin : seul le début ou la fin compte ;
   *  plage : compris entre deux bornes ; date : égale à une date ou dans une période. */
  mode: "egal" | "debut" | "fin" | "plage" | "date";
  motifs?: string[];
  plages?: [string, string][];
  dates?: { de: string; a: string | null }[];
}

export interface Repere {
  libelle: string;
  valeurs: Valeur[];
  /** Repère à vérifier ; sinon simple information (« tous les lots »). */
  aCocher: boolean;
  verif?: Verif;
  /** EAN-13 à dessiner. */
  ean?: string;
  lien?: { href: string; texte: string };
}

/** Une ligne du tableau « Trouvez votre produit » : un code-barres et ce qui l'accompagne. */
export interface Variante {
  code: string;
  /** Code groupé comme sous les barres : « 3 760348 680636 ». */
  codeGroupe: string;
  lot: string | null;
  date: string | null;
}

export interface ReperesFiche {
  /** Plusieurs produits : chacun est un couple code-barres + lot (+ date) à reconnaître d'un bloc. */
  variantes: Variante[] | null;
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

function grouper(code: string): string {
  return /^\d{13}$/.test(code) ? `${code[0]} ${code.slice(1, 7)} ${code.slice(7)}` : code;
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
  options: { plagesVin: string[] | null; lienListe: string | null; modeles?: string | null },
): ReperesFiche {
  const reperes: Repere[] = [];
  const aides: string[] = [];

  // ---------------------------------------------------------------- code-barres
  const codes = unique(produits.flatMap((p) => (p.gtin ? [codeAffiche(p.gtin)] : [])));
  const codeMagasin = produits.some((p) => p.gtinMagasin);
  const dateDe = (p: Produit) =>
    p.dateLimite ? (p.dateLimiteFin ? `du ${dateEmballage(p.dateLimite)} au ${dateEmballage(p.dateLimiteFin)}` : dateEmballage(p.dateLimite)) : null;

  // Plusieurs codes-barres : chaque produit est un couple code + lot (+ date).
  // Afficher les codes puis les lots séparément ferait perdre ce lien.
  const tableau = codes.length > 1;
  let variantes: Variante[] | null = null;
  let datesDansTableau = false;
  if (tableau) {
    const vus = new Set<string>();
    const lignes: Variante[] = [];
    for (const p of produits) {
      if (!p.gtin) continue;
      const code = codeAffiche(p.gtin);
      const lot =
        p.typeLot === "precis" ? (p.lotMotifs?.[0] ?? p.lot) : p.typeLot === "prefixe" ? `${p.lotMotifs?.join(" ou ")}…` : p.typeLot === "suffixe" ? `…${p.lotMotifs?.join(" ou ")}` : null;
      const date = dateDe(p);
      const cle = `${code}|${lot}|${date}`;
      if (vus.has(cle)) continue;
      vus.add(cle);
      lignes.push({ code, codeGroupe: grouper(code), lot, date });
    }
    variantes = lignes;
    datesDansTableau = new Set(lignes.map((l) => l.date)).size > 1;
    if (!datesDansTableau) for (const l of lignes) l.date = null;
    if (codeMagasin) aides.push("Un code-barres qui commence par 2 est propre au magasin : il est imprimé sur l'étiquette de prix.");
  }

  if (codes.length > 0 && !tableau) {
    reperes.push({
      libelle: plusieurs(codeMagasin ? "Code-barres du magasin" : "Code-barres", codes.length),
      valeurs: limiter(codes.map((texte) => ({ texte }))),
      aCocher: true,
      verif: { genre: "code", mode: "egal", motifs: codes },
      ...(codes.length === 1 && /^\d{13}$/.test(codes[0]!) ? { ean: codes[0]! } : {}),
    });
    if (codeMagasin) aides.push("Un code-barres qui commence par 2 est propre au magasin : il est imprimé sur l'étiquette de prix.");
  }

  // ---------------------------------------------------------------- lot
  const types = new Set(produits.map((p) => p.typeLot));
  const motifs = (type: string) => unique(produits.filter((p) => p.typeLot === type).flatMap((p) => p.lotMotifs ?? []));
  let lotListe = false;
  let tousLesLots = false;

  if (tableau && (types.has("precis") || types.has("prefixe") || types.has("suffixe"))) {
    // Lots déjà dans le tableau, ligne par ligne.
  } else if (types.has("precis")) {
    const lots = motifs("precis");
    reperes.push({ libelle: plusieurs("Numéro de lot", lots.length), valeurs: limiter(lots.map((texte) => ({ texte }))), aCocher: true, verif: { genre: "lot", mode: "egal", motifs: lots } });
    aides.push("Si le lot ou la date diffèrent, votre produit n'est pas concerné.");
  } else if (types.has("prefixe")) {
    const debuts = motifs("prefixe");
    reperes.push({
      libelle: "Numéro de lot, seul le début compte",
      valeurs: debuts.map((texte) => ({ texte, precision: "suivi d'autres caractères" })),
      aCocher: true,
      verif: { genre: "lot", mode: "debut", motifs: debuts },
    });
    aides.push(`Un lot qui commence par ${debuts.join(" ou ")} est concerné, quels que soient les caractères suivants.`);
  } else if (types.has("suffixe")) {
    reperes.push({
      libelle: "Numéro de lot, seule la fin compte",
      valeurs: motifs("suffixe").map((texte) => ({ texte, precision: "précédé d'autres caractères" })),
      aCocher: true,
      verif: { genre: "lot", mode: "fin", motifs: motifs("suffixe") },
    });
  } else if (types.has("plage")) {
    const plage = produits.find((p) => p.typeLot === "plage")?.lotMotifs ?? [];
    reperes.push({
      libelle: "Numéro de lot, compris entre",
      valeurs: [{ texte: `${plage[0] ?? "?"} et ${plage[1] ?? "?"}` }],
      aCocher: true,
      ...(plage[0] && plage[1] ? { verif: { genre: "lot" as const, mode: "plage" as const, plages: [[plage[0], plage[1]] as [string, string]] } } : {}),
    });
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
    reperes.push({
      libelle: plusieurs("Période indiquée sur la fiche", periodes.length),
      valeurs: limiter(periodes.map((texte) => ({ texte }))),
      aCocher: true,
      verif: { genre: "date", mode: "date", dates: produits.flatMap((p) => (p.periodeDebut && p.periodeFin ? [{ de: p.periodeDebut, a: p.periodeFin }] : [])) },
    });
  }

  // ---------------------------------------------------------------- date limite
  const datees = produits.filter((p) => p.dateLimite);
  const dates = unique(datees.map((p) => (p.dateLimiteFin ? `du ${dateEmballage(p.dateLimite!)} au ${dateEmballage(p.dateLimiteFin)}` : dateEmballage(p.dateLimite!))));
  if (dates.length > 0 && !datesDansTableau) {
    const type = datees.map((p) => p.typeDate?.toLowerCase() ?? "").find((t) => LIBELLES_DATE[t]) ?? "";
    reperes.push({
      libelle: plusieurs(LIBELLES_DATE[type] ?? "Date limite", dates.length).replace(" le, l'un", ", l'une").replace("jusqu'au, l'un", "jusqu'au, l'une"),
      valeurs: limiter(dates.map((texte) => ({ texte }))),
      aCocher: true,
      verif: { genre: "date", mode: "date", dates: datees.map((p) => ({ de: p.dateLimite!, a: p.dateLimiteFin })) },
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
      verif: { genre: "texte", mode: "plage", plages: vin.map((plage) => plage.split("-") as [string, string]) },
    });
    aides.push("Le numéro de série (VIN) est sur votre carte grise, rubrique E. Seul le constructeur peut confirmer qu'un véhicule est concerné.");
  }

  // ---------------------------------------------------------------- repli : identifiants du texte des modèles
  // Produits vendus en ligne : leur seul identifiant est souvent un numéro de
  // la plateforme cité dans les modèles (ASIN Amazon, identifiant AliExpress).
  const modeles = options.modeles ?? "";
  const asin = modeles.match(/\basin\s*:?\s*([a-z0-9]{10})\b/i)?.[1];
  if (asin) reperes.push({ libelle: "Référence Amazon (ASIN)", valeurs: [{ texte: asin.toUpperCase() }], aCocher: true, verif: { genre: "texte", mode: "egal", motifs: [asin] } });
  const identifiant = modeles.match(/identifiant unique\s*:?\s*([0-9a-z][0-9a-z-]{5,})/i)?.[1];
  if (identifiant) reperes.push({ libelle: "Identifiant du produit chez le vendeur", valeurs: [{ texte: identifiant }], aCocher: true, verif: { genre: "texte", mode: "egal", motifs: [identifiant] } });

  if (reperes.length === 0 && !variantes) {
    // Rien de structuré : on montre ce que la fiche indique, sans l'interpréter
    // (périodes de fabrication rédigées en anglais, références libres).
    const indications = unique(produits.flatMap((p) => (p.reference && !p.periodeDebut ? [p.reference] : [])));
    if (indications.length > 0) {
      reperes.push({ libelle: "Indication de la fiche", valeurs: indications.slice(0, 3).map((t) => ({ texte: t.charAt(0).toUpperCase() + t.slice(1) })), aCocher: false });
    } else if (modeles) {
      reperes.push({ libelle: "Modèle ou référence", valeurs: [{ texte: modeles.length > 160 ? `${modeles.slice(0, 160).replace(/\s+\S*$/, "")}…` : modeles }], aCocher: false });
    }
  }

  const aCocher = reperes.filter((r) => r.aCocher).length;
  let depart = aCocher > 1
    ? `Tapez ce qui est écrit sur votre emballage : un seul repère différent suffit, votre produit n'est alors pas concerné.`
    : "Tapez ce qui est écrit sur votre emballage : s'il est différent, votre produit n'est pas concerné.";
  let concerne = `Les ${aCocher} repères correspondent : votre produit est concerné. Suivez la rubrique 2.`;
  if (variantes) {
    depart = aCocher > 0
      ? "Trouvez votre produit dans le tableau, puis tapez les autres repères de votre emballage."
      : "Trouvez votre produit dans le tableau : code-barres et lot doivent correspondre sur la même ligne.";
    concerne = "Votre produit est dans la liste : il est concerné. Suivez la rubrique 2.";
  }
  if (vin.length > 0) {
    depart = "Comparez avec votre carte grise et le carnet du véhicule.";
    concerne = "Votre véhicule semble concerné : contactez un concessionnaire de la marque avec votre numéro de série.";
  } else if (lotListe) {
    depart = "Vérifiez les repères ci-dessous, puis cherchez votre lot dans la liste officielle.";
    concerne = "Les repères correspondent : vérifiez votre lot dans la liste officielle avant de conclure.";
    aides.push("Si votre lot n'est pas dans la liste officielle, votre produit n'est pas concerné.");
  } else if (tousLesLots) {
    depart = "Tous les lots sont concernés : seuls les repères ci-dessus comptent.";
  }
  if (aCocher === 0 && !variantes && !lotListe && !tousLesLots) {
    depart = "Rien à vérifier précisément : comparez votre produit avec la description et la photo.";
  }
  if (aCocher === 1) concerne = concerne.replace("Les 1 repères correspondent", "Le repère correspond");

  return { variantes, reperes, depart, concerne, aide: aides.join(" ") };
}
