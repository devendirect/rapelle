// Image de partage d'un rappel (1200 × 630, PNG) : ce que l'on voit quand le lien circule
// dans WhatsApp, un SMS ou un réseau social. Nom du produit, marque, risque, consigne, lot
// ou date, photo, et rappelle.fr. Dessinée en SVG puis convertie par sharp ; fabriquée une
// fois par version de la fiche et gardée sur disque (PARTAGE_DIR, par défaut .cache/partage).
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { accentuer, dictionnaireAccents } from "./accents.ts";
import { consignes, dateEmballage, dateLongue, libelleProduit, nomMarque, numeroVersUrl } from "./format.ts";
import { fiche, type FicheComplete, type Produit } from "./requetes.ts";

const DOSSIER = process.env.PARTAGE_DIR ?? join(process.cwd(), ".cache", "partage");
const L = 1200;
const H = 630;
const POLICE = "Archivo, 'DejaVu Sans', Arial, Helvetica, sans-serif";

const xml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Largeur approchée d'un texte en pixels, calée sur DejaVu Sans (la plus large des polices
 * possibles sur le serveur) : les lignes coupées ici tiennent aussi en Arial ou en Archivo.
 */
function largeur(texte: string, taille: number, gras = false): number {
  let u = 0;
  for (const c of texte) {
    if (/[ il.,:;'’|!ïîíìj()\[\]f t]/.test(c)) u += 0.34;
    else if (/[MWmw@%]/.test(c)) u += 0.92;
    else if (/[A-ZÀ-ÝŒ]/.test(c)) u += 0.72;
    else if (/[0-9]/.test(c)) u += 0.64;
    else u += 0.6;
  }
  return u * taille * (gras ? 1.1 : 1);
}

/** Coupe un texte en lignes d'au plus `max` pixels, `nb` lignes, avec « … » si besoin. */
function lignes(texte: string, max: number, nb: number, taille: number, gras = false): string[] {
  const mots = texte.split(/\s+/).filter(Boolean);
  const resultat: string[] = [];
  let ligne = "";
  for (const mot of mots) {
    if (!ligne) ligne = mot;
    else if (largeur(`${ligne} ${mot}`, taille, gras) <= max) ligne += ` ${mot}`;
    else {
      resultat.push(ligne);
      ligne = mot;
    }
  }
  if (ligne) resultat.push(ligne);
  const coupees = resultat.slice(0, nb);
  const trop = resultat.length > nb;
  // Un mot seul plus long que la ligne (référence, nom collé) est coupé lui aussi.
  return coupees.map((l, i) => {
    let t = l;
    const dernier = i === coupees.length - 1 && trop;
    if (!dernier && largeur(t, taille, gras) <= max) return t;
    if (dernier) t = t.replace(/\s*\S*$/, "") || t;
    while (t.length > 1 && largeur(`${t}…`, taille, gras) > max) t = t.slice(0, -1);
    return `${t.replace(/[\s,;:·-]+$/, "")}…`;
  });
}

/** Nom de risque assez court pour une ligne : sans parenthèse, formes longues raccourcies. */
function risqueCourt(libelle: string): string {
  const court: Record<string, string> = {
    "Moisissures et autres micro-organismes": "Moisissures",
    "Défaut d'étanchéité ou de conditionnement": "Défaut d'emballage",
    "Dépassement de seuils de sécurité": "Seuils de sécurité dépassés",
    "Résidus de médicaments vétérinaires": "Médicaments vétérinaires",
  };
  return court[libelle] ?? libelle.replace(/\s*\([^)]*\)\s*$/, "");
}

/** Lot à comparer avec l'emballage : « Tous les lots », un numéro, un début de numéro… ou null. */
function lotAffiche(produits: Produit[]): string | null {
  if (produits.some((p) => p.typeLot === "tous" || (p.typeLot === "description" && /tous les lots/i.test(p.lot ?? "")))) return "Tous les lots";
  const motifs = [
    ...new Set(
      produits.flatMap((p) => {
        const m = p.lotMotifs ?? [];
        if (p.typeLot === "precis") return [m[0] ?? p.lot ?? ""];
        if (p.typeLot === "liste") return m.length > 0 ? m : [];
        if (p.typeLot === "prefixe") return m.map((x) => `${x}…`);
        if (p.typeLot === "suffixe") return m.map((x) => `…${x}`);
        return [];
      }),
    ),
  ].filter((x) => x && x.length <= 30);
  if (motifs.length === 0) return null;
  return motifs.length === 1 ? motifs[0]! : `${motifs[0]} (+ ${motifs.length - 1} autre${motifs.length > 2 ? "s" : ""})`;
}

/** Date limite à comparer : une date, ou la première et le nombre des autres. */
function dateAffichee(produits: Produit[]): string | null {
  const dates = [...new Set(produits.flatMap((p) => (p.dateLimite ? [p.dateLimite] : [])))].sort();
  if (dates.length === 0) return null;
  const premiere = dateEmballage(dates[0]!);
  return dates.length === 1 ? premiere : `${premiere} (+ ${dates.length - 1} autre${dates.length > 2 ? "s" : ""})`;
}

/** Lieu de vente en quelques mots. */
function lieuVente(f: FicheComplete["fiche"], departements: FicheComplete["departements"]): string | null {
  if (f.franceEntiere) return "Partout en France";
  const horsRegions = departements.filter((d) => !d.parRegion);
  const morceaux = [
    ...f.regions,
    ...(horsRegions.length === 0 ? [] : horsRegions.length <= 2 ? horsRegions.map((d) => `${d.nom} (${d.code})`) : [`${horsRegions.length} départements`]),
  ];
  return morceaux.length > 0 ? morceaux.join(", ") : null;
}

/** Photo officielle (rappel.conso.gouv.fr) redimensionnée, ou null. */
async function photo(src: string | undefined): Promise<Buffer | null> {
  if (!src || !/^https:\/\/rappel\.conso\.gouv\.fr\/image\/[0-9a-f-]{36}\.jpg$/i.test(src)) return null;
  try {
    const r = await fetch(src, { headers: { "User-Agent": "Rappelle (partage)" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    return await sharp(Buffer.from(await r.arrayBuffer())).rotate().resize(PHOTO, PHOTO, { fit: "contain", background: "#ffffff" }).png().toBuffer();
  } catch {
    return null;
  }
}

/** Change à chaque refonte du dessin : les images gardées sur disque sont alors refaites. */
const MISE_EN_PAGE = 2;
const PHOTO = 420;

/** L'image PNG de partage d'une fiche, ou null si la fiche n'existe pas. */
export async function imagePartage(numero: string): Promise<Buffer | null> {
  const donnees = await fiche(numero);
  if (!donnees) return null;
  const { fiche: f, produits, risques, enseignes, departements } = donnees;
  const fichier = join(DOSSIER, `${numeroVersUrl(numero)}-v${f.version ?? 0}-${f.statut}-m${MISE_EN_PAGE}.png`);
  try {
    return await readFile(fichier);
  } catch {
    // Pas encore fabriquée.
  }

  const dico = await dictionnaireAccents();
  const image = await photo(f.images?.[0]);
  const enCours = f.statut !== "close";
  const couleur = enCours ? "#a3361f" : "#2f6a4f";
  const X = 60;
  // Colonne de texte : à gauche de la photo, ou toute la largeur sans photo.
  const largeurCol = image ? 1140 - PHOTO - 40 - X : L - 2 * X;

  // Repères, par ordre d'importance : ce qui permet de savoir si l'on est concerné.
  const risque = risques.find((r) => r.slug !== "autre-risque") ?? risques[0];
  const chez = enseignes.filter((e) => e.type === "enseigne").map((e) => e.nom);
  const reperes: [string, string][] = (
    [
      ["Risque", risque ? risqueCourt(risque.libelle) : null],
      ["Vendu", lieuVente(f, departements)],
      ["Lot", lotAffiche(produits)],
      ["Date", dateAffichee(produits)],
      ["Chez", chez.length > 0 ? chez.slice(0, 3).join(", ") + (chez.length > 3 ? "…" : "") : null],
    ] as [string, string | null][]
  ).filter((r): r is [string, string] => !!r[1]);

  // Les consignes à la suite tant qu'elles tiennent sur deux lignes (« Jetez-le. » seul en dit peu).
  let lignesConsigne: string[] = [];
  if (enCours) {
    let texte = "";
    const liste = consignes(f.conduites);
    // En alimentation, « Jetez-le. » seul ne dit pas l'essentiel.
    if (f.categorie === "alimentation" && liste.length > 0 && !liste.some((c) => /^Ne consommez/.test(c))) liste.unshift("Ne consommez pas ce produit.");
    for (const c of liste) {
      const essai = texte ? `${texte} ${c}` : c;
      const l = lignes(essai, largeurCol - 40, 3, 27, true);
      if (texte && (l.length > 2 || l.some((x) => x.endsWith("…")))) break;
      texte = essai;
    }
    lignesConsigne = texte ? lignes(texte, largeurCol - 40, 2, 27, true) : [];
  }
  const hautConsigne = lignesConsigne.length === 0 ? 0 : 24 + lignesConsigne.length * 34;
  const basContenu = H - 72 - 22 - (hautConsigne ? hautConsigne + 18 : 0);

  const marque = nomMarque(f.marque, f.marqueTexte);
  const avecMarque = marque !== "Sans marque" && marque !== "Marque non précisée";
  // Le titre prend la place qui reste, entre une et trois lignes ; les repères en trop sautent.
  const haut = 120;
  let rangs = reperes.slice(0, 4);
  const place = () => basContenu - haut - (avecMarque ? 42 : 0) - 16 - rangs.length * 42;
  // Hauteur d'un titre de n lignes : 50 pour la première, 62 pour chacune des suivantes.
  const lignesPossibles = () => Math.max(1, Math.min(3, 1 + Math.floor((place() - 50) / 62)));
  const libelle = libelleProduit(accentuer(f.libelle, dico));
  const besoin = Math.min(2, lignes(libelle, largeurCol, 3, 52, true).length);
  while (rangs.length > 2 && lignesPossibles() < besoin) rangs = rangs.slice(0, -1);
  const titre = lignes(libelle, largeurCol, lignesPossibles(), 52, true);

  const textes: string[] = [];
  let y = haut + 50;
  for (const l of titre) {
    textes.push(`<text x="${X}" y="${y}" font-size="52" font-weight="700" fill="#14262b">${xml(l)}</text>`);
    y += 62;
  }
  y -= 62;
  if (avecMarque) {
    y += 42;
    textes.push(`<text x="${X}" y="${y}" font-size="28" fill="#56686d">${xml(lignes(marque, largeurCol, 1, 28)[0]!)}</text>`);
  }
  y += 16;
  const decalage = 118;
  for (const [nom, valeur] of rangs) {
    y += 42;
    const fort = nom === "Risque";
    textes.push(`<text x="${X}" y="${y}" font-size="21" font-weight="700" fill="#56686d" letter-spacing="1">${nom.toUpperCase()}</text>`);
    textes.push(
      `<text x="${X + decalage}" y="${y}" font-size="29" ${fort ? `font-weight="700" fill="${couleur}"` : `fill="#14262b"`}>${xml(lignes(valeur, largeurCol - decalage, 1, 29, fort)[0]!)}</text>`,
    );
  }

  let blocConsigne = "";
  if (hautConsigne) {
    const yc = H - 72 - 22 - hautConsigne;
    blocConsigne =
      `<rect x="${X}" y="${yc}" width="${largeurCol}" height="${hautConsigne}" rx="12" fill="#fbe5df" stroke="#efb9ab" stroke-width="2"/>\n  ` +
      lignesConsigne.map((l, i) => `<text x="${X + 20}" y="${yc + 12 + 28 + i * 34}" font-size="27" font-weight="700" fill="#7d2715">${xml(l)}</text>`).join("\n  ");
  }

  const photoY = 96 + Math.round((H - 72 - 96 - PHOTO) / 2);
  const photoX = 1140 - PHOTO;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}" font-family="${POLICE}">
  <rect width="${L}" height="${H}" fill="#ffffff"/>
  <rect width="${L}" height="96" fill="${couleur}"/>
  <text x="${X}" y="62" font-size="36" font-weight="800" fill="#ffffff" letter-spacing="1">${enCours ? "RAPPEL DE PRODUIT" : "RAPPEL TERMINÉ"}</text>
  <text x="${L - X}" y="60" font-size="26" fill="#ffffff" text-anchor="end">${xml(`Publié le ${dateLongue(f.publieLe)}`)}</text>
  ${image ? `<rect x="${photoX - 2}" y="${photoY - 2}" width="${PHOTO + 4}" height="${PHOTO + 4}" rx="14" fill="#ffffff" stroke="#d6e0e2" stroke-width="2"/>` : ""}
  ${textes.join("\n  ")}
  ${blocConsigne}
  <rect y="${H - 72}" width="${L}" height="72" fill="#f1f4f4"/>
  <text x="${X}" y="${H - 26}" font-size="32" font-weight="800" fill="#0e4a57">rappelle.fr</text>
  <text x="${L - X}" y="${H - 28}" font-size="26" fill="#33464b" text-anchor="end">Vérifiez votre produit : lot, date, code-barres</text>
</svg>`;

  let png = sharp(Buffer.from(svg));
  if (image) png = png.composite([{ input: image, left: photoX, top: photoY }]);
  const resultat = await png.png({ compressionLevel: 9 }).toBuffer();
  try {
    await mkdir(DOSSIER, { recursive: true });
    const temporaire = `${fichier}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temporaire, resultat);
    await rename(temporaire, fichier);
  } catch {
    // Disque en lecture seule : l'image est quand même servie.
  }
  return resultat;
}
