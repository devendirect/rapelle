import { formaterDateIso } from "./date-iso.ts";
import { parserDateFrancaise } from "./french-date.ts";

// Le « lot » extrait d'identification_produits n'est pas toujours un numéro.
// Sur 35 812 blocs du fichier réel : 4 275 « tous les lots », 1 052 renvois vers
// une liste jointe, des débuts de numéro (« lots commençant par : l pl1 »),
// des plages, des périodes de vente ou de fabrication (tous les véhicules),
// et des descriptions de produit glissées à la place du lot. Le site ne peut
// pas proposer « comparez avec votre emballage » sans savoir lequel.

export type TypeLot =
  | "precis"
  | "tous"
  | "liste"
  | "prefixe"
  | "suffixe"
  | "plage"
  | "periode"
  | "description"
  | "absent";

export interface LotAnalyse {
  type: TypeLot;
  /** Débuts, fins ou bornes de numéro, selon le type (ex. ["l pl1", "l pl2"]). */
  motifs: string[];
  periodeDebut: string | null;
  periodeFin: string | null;
}

const VIDE: LotAnalyse = { type: "absent", motifs: [], periodeDebut: null, periodeFin: null };

const MOTIF_TOUS = /^(?:tous|toutes|all lots?\b|pas de num[eé]ro de lot)/;
const MOTIF_LISTE = /\bliste\b|pi[eè]ce jointe|\bpj\b|affichette|ci-joint/;
const MOTIF_PREFIXE = /commen[cç]ant?s? par\s*:?\s*(.+)$/;
const MOTIF_SUFFIXE = /(?:terminent|terminant|finissant|finissent) par\s*:?\s*(.+)$/;
const MOTIF_PLAGE =
  /(?:du|des|de)\s+(?:lots?\s+)?(?:n[°o]\s*)?([a-z0-9]+)\s+(?:au|à)\s+(?:lots?\s+)?(?:n[°o]\s*)?([a-z0-9]+)|compris entre\s+([a-z0-9]+)\s+et\s+([a-z0-9]+)/;
const MOTIF_DATE = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/g;

function decouperMotifs(texte: string): string[] {
  return texte
    .replace(/[.;]+$/, "")
    .split(/\s+et\s+|\s*[,;/]\s*|\s+ou\s+/)
    .map((m) => m.replace(/^(?:lots?\s*)?(?:n[°o]\s*)?:?\s*/, "").trim())
    .filter((m) => m.length > 0);
}

function datesDuTexte(texte: string): string[] {
  const dates: string[] = [];
  for (const m of texte.matchAll(MOTIF_DATE)) {
    const annee = m[3]!.length === 2 ? `20${m[3]}` : m[3]!;
    const iso = parserDateFrancaise(`${m[1]}/${m[2]}/${annee}`);
    if (iso) dates.push(iso);
  }
  return dates;
}

// Mois écrits en toutes lettres, en anglais (anciennes fiches de véhicules,
// issues du système d'alerte européen) comme en français.
const MOIS_EN_LETTRES: Readonly<Record<string, number>> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8,
  september: 9, october: 10, november: 11, december: 12,
  janvier: 1, fevrier: 2, février: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7,
  aout: 8, août: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12, décembre: 12,
};
const MOTIF_DATE_LETTRES = new RegExp(`(?:\\b(\\d{1,2})(?:er)?\\s+)?\\b(${Object.keys(MOIS_EN_LETTRES).join("|")})\\s+(\\d{4})\\b`, "g");
// Années seules, seulement dans une tournure de période : « between 1998 and
// 1999 », « from 2009 to 2013 », « year 2022 », « de 2009 à 2013 ».
const MOTIF_ANNEES = /\b(?:between|from|year|entre|de|du|année)\s+((?:19|20)\d{2})(?:\s+(?:and|to|et|à|au|-)\s+((?:19|20)\d{2}))?\b/;

const dernierJour = (annee: number, mois: number) => new Date(Date.UTC(annee, mois, 0)).getUTCDate();

/**
 * Période écrite en toutes lettres : « 30 september 2019 to 20 september 2021 »,
 * « between april 2000 and september 2004 » (du 1er du premier mois au dernier
 * jour du second), « between 1998 and 1999 » (années entières).
 */
function periodeEnLettres(texte: string): { debut: string; fin: string } | null {
  const dates = [...texte.matchAll(MOTIF_DATE_LETTRES)].map((m) => ({
    jour: m[1] ? Number(m[1]) : null,
    mois: MOIS_EN_LETTRES[m[2]!]!,
    annee: Number(m[3]),
  }));
  if (dates.length > 0) {
    const premiere = dates[0]!;
    const derniere = dates[dates.length - 1]!;
    const debut = formaterDateIso(premiere.annee, premiere.mois, premiere.jour ?? 1);
    const fin = formaterDateIso(derniere.annee, derniere.mois, derniere.jour ?? dernierJour(derniere.annee, derniere.mois));
    if (debut && fin) return debut <= fin ? { debut, fin } : { debut: fin, fin: debut };
  }
  // « 01.2011 - 06.2015 » : mois et année.
  const moisAnnees = texte.match(/\b(\d{1,2})[./](\d{4})\s*[-–]\s*(\d{1,2})[./](\d{4})\b/);
  if (moisAnnees) {
    const [m1, a1, m2, a2] = [1, 2, 3, 4].map((i) => Number(moisAnnees[i]));
    const debut = formaterDateIso(a1!, m1!, 1);
    const fin = m2! >= 1 && m2! <= 12 ? formaterDateIso(a2!, m2!, dernierJour(a2!, m2!)) : null;
    if (debut && fin) return { debut, fin };
  }
  // « 2020-2022 », « 2024 - 2027 (ex30) » : plage d'années.
  const plageAnnees = texte.match(/\b((?:19|20)\d{2})\s*[-–]\s*((?:19|20)\d{2})\b/);
  if (plageAnnees) {
    const a = Number(plageAnnees[1]);
    const b = Number(plageAnnees[2]);
    return { debut: `${Math.min(a, b)}-01-01`, fin: `${Math.max(a, b)}-12-31` };
  }
  const annees = texte.match(MOTIF_ANNEES);
  if (annees) {
    const a = Number(annees[1]);
    const b = annees[2] ? Number(annees[2]) : a;
    return { debut: `${Math.min(a, b)}-01-01`, fin: `${Math.max(a, b)}-12-31` };
  }
  return null;
}

// Une description de produit glissée dans le champ lot : plusieurs mots
// alphabétiques, là où un lot est un code ("5175n", "l pl0240", "60856138").
function ressembleAUneDescription(texte: string): boolean {
  return texte.split(/\s+/).filter((mot) => /^[a-zàâäéèêëîïôöùûüç'’-]{3,}$/.test(mot)).length >= 2;
}

export function analyserLot(lotBrut: string | null): LotAnalyse {
  if (!lotBrut) return VIDE;
  const lot = lotBrut.trim().toLowerCase().replace(/\s+/g, " ");
  if (lot.length === 0) return VIDE;

  if (MOTIF_LISTE.test(lot)) return { ...VIDE, type: "liste" };

  const prefixe = lot.match(MOTIF_PREFIXE);
  if (prefixe) return { ...VIDE, type: "prefixe", motifs: decouperMotifs(prefixe[1]!) };

  const suffixe = lot.match(MOTIF_SUFFIXE);
  if (suffixe) return { ...VIDE, type: "suffixe", motifs: decouperMotifs(suffixe[1]!) };

  // Les dates passent avant « tous » : « tous à partir du 01/02/2026 jusqu'au
  // 15/02/2026 » est une période, pas un lot quelconque.
  const dates = datesDuTexte(lot);
  if (dates.length > 0) {
    const triees = [...dates].sort();
    return { ...VIDE, type: "periode", periodeDebut: triees[0]!, periodeFin: triees[triees.length - 1]! };
  }
  const enLettres = periodeEnLettres(lot);
  if (enLettres) return { ...VIDE, type: "periode", periodeDebut: enLettres.debut, periodeFin: enLettres.fin };

  if (MOTIF_TOUS.test(lot)) return { ...VIDE, type: "tous" };

  const plage = lot.match(MOTIF_PLAGE);
  if (plage) {
    const debut = plage[1] ?? plage[3]!;
    const fin = plage[2] ?? plage[4]!;
    return { ...VIDE, type: "plage", motifs: [debut, fin] };
  }

  if (ressembleAUneDescription(lot)) return { ...VIDE, type: "description" };
  return { ...VIDE, type: "precis", motifs: [lot] };
}

// Plages de numéros de série (VIN, « niv » en français) citées dans
// modeles_ou_references des véhicules : « niv : vf3ydg8f9tg054052 - vf3ydt6f7vmd45765 ».
// Un VIN fait 17 caractères et exclut I, O et Q.
const MOTIF_PLAGE_VIN = /\b([a-hj-npr-z0-9]{17})\s*[-–]\s*([a-hj-npr-z0-9]{17})\b/gi;

export function extrairePlagesVin(texte: string | null): string[] {
  if (!texte || !/\b(?:niv|vin)\b/i.test(texte)) return [];
  return [...texte.matchAll(MOTIF_PLAGE_VIN)].map((m) => `${m[1]!.toUpperCase()}-${m[2]!.toUpperCase()}`);
}
