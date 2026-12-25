// Images de partage (1200 × 630, PNG) : ce que l'on voit quand un lien circule dans WhatsApp,
// un SMS ou un réseau social. Une par fiche de rappel (produit, risque, lieu de vente, lot,
// consigne, photo), par article, par affaire et par bilan du mois. Dessinées en SVG puis
// converties par sharp ; fabriquées une fois et gardées sur disque (PARTAGE_DIR, par défaut
// .cache/partage), avec dans le nom ce qui doit les faire refaire (version, total…).
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { accentuer, dictionnaireAccents } from "./accents.ts";
import { article, jourLisible } from "./actualites.ts";
import { affaire, nomAffaire } from "./affaires.ts";
import { bilanMois } from "./bilan-mois.ts";
import { lignes as lignesSql } from "./db.ts";
import { consignes, dateEmballage, dateLongue, libelleProduit, nomMarque, numeroVersUrl } from "./format.ts";
import { fiche, rappelsParNumeros, type FicheComplete, type Produit } from "./requetes.ts";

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
  // Espace insécable devant « : ; ! ? » : la ponctuation ne commence jamais une ligne.
  const mots = texte.replace(/ +([:;!?»])/g, "\u00a0$1").split(/[ \t\r\n]+/).filter(Boolean);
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
async function photo(src: string | null | undefined, largeurPhoto = PHOTO, hauteurPhoto = PHOTO): Promise<Buffer | null> {
  if (!src || !/^https:\/\/rappel\.conso\.gouv\.fr\/image\/[0-9a-f-]{36}\.jpg$/i.test(src)) return null;
  try {
    const r = await fetch(src, { headers: { "User-Agent": "Rappelle (partage)" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    return await sharp(Buffer.from(await r.arrayBuffer())).rotate().resize(largeurPhoto, hauteurPhoto, { fit: "contain", background: "#ffffff" }).png().toBuffer();
  } catch {
    return null;
  }
}

/** Image gardée sur disque, ou null. */
async function depuisDisque(fichier: string): Promise<Buffer | null> {
  try {
    return await readFile(fichier);
  } catch {
    return null;
  }
}

/** Convertit le SVG en PNG (avec les photos posées dessus) et le garde sur disque. */
async function fabriquer(fichier: string, svg: string, photos: { input: Buffer; left: number; top: number }[] = []): Promise<Buffer> {
  let png = sharp(Buffer.from(svg));
  if (photos.length > 0) png = png.composite(photos);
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

/** Bandeau du haut : titre à gauche, précision à droite. */
const bandeau = (couleur: string, titre: string, droite: string) =>
  `<rect width="${L}" height="96" fill="${couleur}"/>
  <text x="60" y="62" font-size="36" font-weight="800" fill="#ffffff" letter-spacing="1">${xml(titre)}</text>
  <text x="${L - 60}" y="60" font-size="26" fill="#ffffff" text-anchor="end">${xml(droite)}</text>`;

/** Pied gris : rappelle.fr et une phrase d'appel. */
const pied = (droite: string) =>
  `<rect y="${H - 72}" width="${L}" height="72" fill="#f1f4f4"/>
  <text x="60" y="${H - 26}" font-size="32" font-weight="800" fill="#0e4a57">rappelle.fr</text>
  <text x="${L - 60}" y="${H - 28}" font-size="26" fill="#33464b" text-anchor="end">${xml(droite)}</text>`;

/** Une ligne « ÉTIQUETTE  valeur ». */
const repere = (x: number, y: number, decalage: number, nom: string, valeur: string, max: number, couleur?: string) =>
  `<text x="${x}" y="${y}" font-size="21" font-weight="700" fill="#56686d" letter-spacing="1">${xml(nom.toUpperCase())}</text>
  <text x="${x + decalage}" y="${y}" font-size="29" ${couleur ? `font-weight="700" fill="${couleur}"` : `fill="#14262b"`}>${xml(lignes(valeur, max - decalage, 1, 29, !!couleur)[0]!)}</text>`;

/** Écart en pour cent, avec le vrai signe moins : « −10 % », « +4 % », ou null. */
function ecart(n: number, avant: number): string | null {
  if (!avant) return null;
  const pc = Math.round(((n - avant) / avant) * 100);
  return pc === 0 ? "0 %" : `${pc > 0 ? "+" : "−"}${Math.abs(pc)} %`;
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
  const garde = await depuisDisque(fichier);
  if (garde) return garde;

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

  return fabriquer(fichier, svg, image ? [{ input: image, left: photoX, top: photoY }] : []);
}

// ------------------------------------------------------------ article (Actualités)

const LOGO = `<g fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.6 6.6H11.4L3.8 16l7.6 9.4H26a3.2 3.2 0 0 0 3.2-3.2V9.8A3.2 3.2 0 0 0 26 6.6H20.6"/><path d="M24.4 2.8 20.6 6.6l3.8 3.8"/></g><circle cx="11.6" cy="16" r="2.5" fill="#ffffff"/>`;
const empreinte = (texte: string) => createHash("sha1").update(texte).digest("hex").slice(0, 10);

/** Image d'un article : son titre sur le fond pétrole du site, son genre en étiquette ambre. */
export async function imageArticle(slug: string): Promise<Buffer | null> {
  const x = await article(slug);
  if (!x) return null;
  const { titre, genre, date } = x.data;
  const jour = date.toISOString().slice(0, 10);
  const fichier = join(DOSSIER, `article-${slug}-${empreinte(`${titre}|${genre}|${jour}`)}-m${MISE_EN_PAGE}.png`);
  const garde = await depuisDisque(fichier);
  if (garde) return garde;

  // Le plus grand corps qui fait tenir le titre en trois lignes, sinon quatre lignes en petit.
  let taille = 66;
  let morceaux = lignes(titre, L - 120, 3, taille, true);
  while (taille > 50 && morceaux.some((l) => l.endsWith("…"))) {
    taille -= 4;
    morceaux = lignes(titre, L - 120, taille <= 54 ? 4 : 3, taille, true);
  }
  const pas = Math.round(taille * 1.2);
  const etiquette = genre.toUpperCase();
  const largeurEtiquette = Math.round(largeur(etiquette, 22, true) + 40);
  const hautTitre = morceaux.length * pas;
  const y0 = Math.round(150 + (330 - hautTitre) / 2 + taille);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}" font-family="${POLICE}">
  <rect width="${L}" height="${H}" fill="#0e4a57"/>
  <rect x="60" y="70" width="${largeurEtiquette}" height="42" rx="8" fill="#f2b232"/>
  <text x="${60 + largeurEtiquette / 2}" y="99" font-size="22" font-weight="800" fill="#2b1d00" text-anchor="middle" letter-spacing="1">${xml(etiquette)}</text>
  ${morceaux.map((l, i) => `<text x="60" y="${y0 + i * pas}" font-size="${taille}" font-weight="800" fill="#ffffff">${xml(l)}</text>`).join("\n  ")}
  <text x="60" y="${H - 110}" font-size="28" fill="#cfe4e7">${xml(`Actualités · ${jourLisible(jour)}`)}</text>
  <g transform="translate(60 ${H - 82}) scale(1.6)">${LOGO}</g>
  <text x="125" y="${H - 42}" font-size="34" font-weight="800" fill="#ffffff">rappelle.fr</text>
  <text x="${L - 60}" y="${H - 44}" font-size="24" fill="#cfe4e7" text-anchor="end">Les rappels produits, en clair</text>
</svg>`;
  return fabriquer(fichier, svg);
}

// ------------------------------------------------------------ affaire

/** « Première marque et 6 autres », la première raccourcie s'il le faut pour que la fin reste lisible. */
function listeCourte(noms: string[], max: number): string {
  if (noms.length === 1) return noms[0]!;
  const suite = ` et ${noms.length - 1} autre${noms.length > 2 ? "s" : ""}`;
  let premier = noms[0]!;
  if (largeur(premier + suite, 29) <= max) return premier + suite;
  while (premier.length > 3 && largeur(`${premier}…${suite}`, 29) > max) premier = premier.slice(0, -1);
  return `${premier.trimEnd()}…${suite}`;
}

const nombreFr = (n: number) => n.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");

/** Image d'une affaire : le nombre de produits rappelés, l'atelier, le risque et quatre photos des fiches. */
export async function imageAffaire(slug: string): Promise<Buffer | null> {
  const a = await affaire(slug);
  if (!a) return null;
  const fichier = join(DOSSIER, `affaire-${slug}-${a.n}-${a.fin}-m${MISE_EN_PAGE}.png`);
  const garde = await depuisDisque(fichier);
  if (garde) return garde;

  const rappels = await rappelsParNumeros(a.numeros);
  const comptes = new Map<string, number>();
  for (const r of rappels) {
    const m = nomMarque(r.marque, r.marqueTexte);
    if (m !== "Sans marque" && m !== "Marque non précisée") comptes.set(m, (comptes.get(m) ?? 0) + 1);
  }
  const marques = [...comptes].sort((x, y) => y[1] - x[1]).map(([m]) => m);

  // Jusqu'à quatre photos officielles, de produits différents.
  const sources = [...new Set(rappels.map((r) => r.image).filter((i): i is string => !!i && i.startsWith("https://rappel.conso.gouv.fr/")))];
  const nb = sources.length >= 4 ? 4 : sources.length >= 2 ? 2 : sources.length;
  const cases =
    nb === 4
      ? [[700, 126, 210, 200], [930, 126, 210, 200], [700, 340, 210, 200], [930, 340, 210, 200]]
      : nb === 2
        ? [[700, 126, 210, 414], [930, 126, 210, 414]]
        : nb === 1
          ? [[700, 126, 440, 414]]
          : [];
  const images = (await Promise.all(cases.map(([, , w, h], i) => photo(sources[i], w! - 8, h! - 8)))).map((img, i) =>
    img ? { input: img, left: cases[i]![0]! + 4, top: cases[i]![1]! + 4 } : null,
  );
  const poses = images.filter((i): i is { input: Buffer; left: number; top: number } => !!i);
  const largeurCol = poses.length > 0 ? 700 - 40 - 60 : L - 120;

  const periode = a.debut === a.fin ? `le ${jourLisible(a.debut)}` : `du ${jourLisible(a.debut).replace(a.debut.slice(0, 4) === a.fin.slice(0, 4) ? ` ${a.debut.slice(0, 4)}` : "", "")} au ${jourLisible(a.fin)}`;
  const atelier = `${nomAffaire(a)}${a.commune && a.nom ? `, ${a.commune}` : ""} (${a.departement})`;
  const rangs = [
    repere(60, 440, 150, "Atelier", atelier, largeurCol),
    a.risque ? repere(60, 484, 150, "Risque", a.risque.nom, largeurCol, "#a3361f") : "",
    marques.length > 0 ? repere(60, 528, 150, marques.length > 1 ? "Marques" : "Marque", listeCourte(marques, largeurCol - 150), largeurCol) : "",
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}" font-family="${POLICE}">
  <rect width="${L}" height="${H}" fill="#ffffff"/>
  ${bandeau("#0e4a57", "AFFAIRE", periode)}
  <text x="56" y="270" font-size="190" font-weight="800" fill="#a3361f">${nombreFr(a.n)}</text>
  <text x="60" y="330" font-size="38" font-weight="700" fill="#14262b">produits rappelés</text>
  <text x="60" y="374" font-size="30" fill="#33464b">venant d'un même établissement</text>
  ${rangs.join("\n  ")}
  ${cases.slice(0, poses.length).map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#ffffff" stroke="#d6e0e2" stroke-width="2"/>`).join("\n  ")}
  ${pied("Votre produit en fait-il partie ? Vérifiez l'ovale")}
</svg>`;
  return fabriquer(fichier, svg, poses);
}

// ------------------------------------------------------------ bilan du mois

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MOIS_COURT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Image d'un bilan du mois : le total, l'écart sur un an, le premier risque et les 13 derniers mois. */
export async function imageBilanMois(annee: number, mois: number): Promise<Buffer | null> {
  const b = await bilanMois(annee, mois);
  if (!b) return null;
  const fichier = join(DOSSIER, `bilan-${annee}-${String(mois).padStart(2, "0")}-${b.total}-${b.complete ? "c" : "p"}-m${MISE_EN_PAGE}.png`);
  const garde = await depuisDisque(fichier);
  if (garde) return garde;

  const debut = new Date(Date.UTC(annee, mois - 13, 1)).toISOString().slice(0, 10);
  const fin = new Date(Date.UTC(annee, mois, 1)).toISOString().slice(0, 10);
  const parMois = await lignesSql<{ m: string; n: number }>(
    `SELECT to_char(date_publication AT TIME ZONE 'Europe/Paris', 'YYYY-MM') AS m, count(*)::int AS n FROM fiche
     WHERE presente_dans_source AND date_publication >= ($1::date)::timestamp AT TIME ZONE 'Europe/Paris'
       AND date_publication < ($2::date)::timestamp AT TIME ZONE 'Europe/Paris' GROUP BY 1`,
    [debut, fin],
  );
  const serie = Array.from({ length: 13 }, (_, i) => {
    const d = new Date(Date.UTC(annee, mois - 13 + i, 1));
    const cle = d.toISOString().slice(0, 7);
    return { mois: d.getUTCMonth(), n: parMois.find((r) => r.m === cle)?.n ?? 0 };
  });

  const nomMois = `${MOIS[mois - 1]} ${annee}`;
  const e = ecart(b.total, b.totalAnPrec);
  const comparaison = e && (b.complete ? `${e} par rapport à ${MOIS[mois - 1]} ${annee - 1}` : `${e} sur la même période de ${MOIS[mois - 1]} ${annee - 1}`);
  const risque = b.risquesAlim.find((r) => r.slug !== "autre-risque");
  const part = risque && b.alimentation > 0 ? Math.round((risque.n / b.alimentation) * 100) : null;
  const rangs = [
    risque && part !== null ? repere(60, 462, 140, "En tête", `${risque.nom}, ${part} % en alimentation`, 640) : "",
    b.affaires.length > 0 ? repere(60, 506, 140, "Affaires", `${b.affaires.length} série${b.affaires.length > 1 ? "s" : ""} de rappels`, 640) : "",
  ];

  const max = Math.max(...serie.map((s) => s.n), 1);
  const x0 = 700, w = 26, ecartBarres = 8, base = 500, hmax = 250;
  const barres = serie
    .map((s, i) => {
      const h = Math.max(2, Math.round((s.n / max) * hmax));
      const x = x0 + i * (w + ecartBarres);
      const dernier = i === serie.length - 1;
      return (
        `<rect x="${x}" y="${base - h}" width="${w}" height="${h}" rx="4" fill="${dernier ? "#0e4a57" : "#b3d3d8"}"/>` +
        (i % 3 === 0 || dernier ? `<text x="${x + w / 2}" y="${base + 28}" font-size="17" text-anchor="middle" fill="#56686d">${MOIS_COURT[s.mois]}</text>` : "") +
        (dernier ? `<text x="${x + w / 2}" y="${base - h - 10}" font-size="20" font-weight="700" text-anchor="middle" fill="#0e4a57">${nombreFr(s.n)}</text>` : "")
      );
    })
    .join("\n  ");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}" font-family="${POLICE}">
  <rect width="${L}" height="${H}" fill="#ffffff"/>
  ${bandeau("#0e4a57", b.complete ? "BILAN DU MOIS" : "BILAN DU MOIS, PROVISOIRE", nomMois.charAt(0).toUpperCase() + nomMois.slice(1))}
  <text x="56" y="290" font-size="170" font-weight="800" fill="#14262b">${nombreFr(b.total)}</text>
  <text x="60" y="348" font-size="38" font-weight="700" fill="#14262b">rappel${b.total > 1 ? "s" : ""} de produits</text>
  ${comparaison ? `<text x="60" y="394" font-size="30" fill="#33464b">${xml(comparaison)}</text>` : ""}
  ${rangs.join("\n  ")}
  ${barres}
  ${pied("Le détail par département sur rappelle.fr")}
</svg>`;
  return fabriquer(fichier, svg);
}
