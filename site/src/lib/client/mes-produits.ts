import { sansCapitales } from "../format.ts";

// « Mes produits » : les codes-barres que la personne a choisi de suivre.
// Gardés seulement sur son appareil (localStorage) : rien n'est envoyé au
// serveur, sauf la liste des codes au moment de vérifier les rappels.

export interface MonProduit {
  code: string;
  /** Nom donné par la personne, ou libellé du rappel. */
  nom: string;
  /** Date d'ajout, AAAA-MM-JJ. */
  ajoute: string;
}

const CLE = "rappelle.mes-produits";

export function lireMesProduits(): MonProduit[] {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE) ?? "[]") as unknown;
    return Array.isArray(brut) ? brut.filter((p): p is MonProduit => typeof p?.code === "string") : [];
  } catch {
    return [];
  }
}

function ecrire(liste: MonProduit[]): boolean {
  try {
    // La liste change : l'alerte de la session doit être recalculée (voir Base.astro).
    sessionStorage.removeItem("rappelle.alerte-mp");
  } catch {
    // Stockage de session indisponible : sans conséquence.
  }
  try {
    localStorage.setItem(CLE, JSON.stringify(liste));
    return true;
  } catch {
    return false;
  }
}

/** Ajoute ou renomme un produit. Renvoie false si le stockage est indisponible (navigation privée…). */
export function ajouterMonProduit(code: string, nom: string): boolean {
  const liste = lireMesProduits().filter((p) => p.code !== code);
  liste.unshift({ code, nom: nom.trim(), ajoute: new Date().toISOString().slice(0, 10) });
  return ecrire(liste);
}

export function retirerMonProduit(code: string): void {
  ecrire(lireMesProduits().filter((p) => p.code !== code));
}

export function estSuivi(code: string): boolean {
  return lireMesProduits().some((p) => p.code === code);
}

export interface RappelDuCode {
  code: string;
  numero: string;
  libelle: string;
  marque: string | null;
  marqueTexte: string | null;
  statut: "en_cours" | "close" | "inconnu";
  publieLe: string;
  image: string | null;
  lots: string[];
  dates: string[];
}

export interface AlerteEurope {
  code: string;
  numero: string;
  publieLe: string | null;
  categorie: string | null;
  produit: string | null;
  marque: string | null;
  nom: string | null;
  risque: string | null;
  paysNotifiant: string | null;
  niveau: string | null;
  lien: string | null;
}

export interface ProduitOff {
  code: string;
  nom: string | null;
  marque: string | null;
  quantite: string | null;
  image: string | null;
}

export interface Verification {
  rappels: RappelDuCode[];
  europe: AlerteEurope[];
  /** Produits Open Food Facts (information collaborative). */
  produits: ProduitOff[];
}

/** Rappels, alertes européennes et produits Open Food Facts connus pour ces codes (voir /api/codes). */
export async function verifierCodesComplet(codes: string[]): Promise<Verification> {
  if (codes.length === 0) return { rappels: [], europe: [], produits: [] };
  const r = await fetch(`/api/codes?c=${encodeURIComponent(codes.join(","))}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = (await r.json()) as { rappels: RappelDuCode[]; europe?: AlerteEurope[]; produits?: ProduitOff[] };
  return { rappels: d.rappels, europe: d.europe ?? [], produits: d.produits ?? [] };
}

/** Nom lisible d'un produit Open Food Facts : « Nutella, Ferrero, 400 g ». */
export function nomOff(p: ProduitOff | undefined): string {
  return p ? [p.nom && sansCapitales(p.nom), p.marque, p.quantite].filter(Boolean).join(", ") : "";
}

/** Rappels connus pour ces codes. */
export async function verifierCodes(codes: string[]): Promise<RappelDuCode[]> {
  return (await verifierCodesComplet(codes)).rappels;
}

/** Échappe un texte avant de l'insérer en HTML. */
export function html(texte: string): string {
  return texte.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
