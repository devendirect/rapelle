// Image de partage d'un rappel (1200 × 630, PNG) : ce que l'on voit quand le lien circule
// dans WhatsApp, un SMS ou un réseau social. Nom du produit, marque, risque, consigne, lot
// ou date, photo, et rappelle.fr. Dessinée en SVG puis convertie par sharp ; fabriquée une
// fois par version de la fiche et gardée sur disque (PARTAGE_DIR, par défaut .cache/partage).
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { accentuer, dictionnaireAccents } from "./accents.ts";
import { consignes, dateEmballage, dateLongue, libelleProduit, nomMarque, numeroVersUrl } from "./format.ts";
import { fiche } from "./requetes.ts";

const DOSSIER = process.env.PARTAGE_DIR ?? join(process.cwd(), ".cache", "partage");
const L = 1200;
const H = 630;
const POLICE = "Archivo, 'DejaVu Sans', Arial, Helvetica, sans-serif";

const xml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Coupe un texte en lignes d'au plus `largeur` caractères, `max` lignes, avec « … » si besoin. */
function lignes(texte: string, largeur: number, max: number): string[] {
  const mots = texte.split(/\s+/).filter(Boolean);
  const resultat: string[] = [];
  let ligne = "";
  for (const mot of mots) {
    if (!ligne) ligne = mot;
    else if (`${ligne} ${mot}`.length <= largeur) ligne += ` ${mot}`;
    else {
      resultat.push(ligne);
      ligne = mot;
    }
  }
  if (ligne) resultat.push(ligne);
  if (resultat.length > max) {
    const coupees = resultat.slice(0, max);
    coupees[max - 1] = `${coupees[max - 1]!.replace(/\s*\S*$/, "")}…`;
    return coupees;
  }
  return resultat;
}

/** Photo officielle (rappel.conso.gouv.fr) redimensionnée, ou null. */
async function photo(src: string | undefined): Promise<Buffer | null> {
  if (!src || !/^https:\/\/rappel\.conso\.gouv\.fr\/image\/[0-9a-f-]{36}\.jpg$/i.test(src)) return null;
  try {
    const r = await fetch(src, { headers: { "User-Agent": "Rappelle (partage)" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    return await sharp(Buffer.from(await r.arrayBuffer())).rotate().resize(400, 400, { fit: "contain", background: "#ffffff" }).png().toBuffer();
  } catch {
    return null;
  }
}

/** L'image PNG de partage d'une fiche, ou null si la fiche n'existe pas. */
export async function imagePartage(numero: string): Promise<Buffer | null> {
  const donnees = await fiche(numero);
  if (!donnees) return null;
  const { fiche: f, produits, risques } = donnees;
  const fichier = join(DOSSIER, `${numeroVersUrl(numero)}-v${f.version ?? 0}-${f.statut}.png`);
  try {
    return await readFile(fichier);
  } catch {
    // Pas encore fabriquée.
  }

  const dico = await dictionnaireAccents();
  const image = await photo(f.images?.[0]);
  // Marge pour une police de remplacement plus large qu'Arial sur le serveur (DejaVu Sans).
  const largeurTexte = image ? 21 : 36;
  const titre = lignes(libelleProduit(accentuer(f.libelle, dico)), largeurTexte, 3);
  const marque = nomMarque(f.marque, f.marqueTexte);
  const risque = risques.find((r) => r.slug !== "autre-risque")?.libelle ?? risques[0]?.libelle ?? null;
  const consigne = consignes(f.conduites)[0] ?? null;
  const p = produits.find((x) => x.lot || x.dateLimite);
  const repere = p
    ? [p.lot && (/^tous/i.test(p.lot) ? "Tous les lots" : `Lot ${p.lot}`), p.dateLimite && `Date limite ${dateEmballage(p.dateLimite)}`].filter(Boolean).join(" · ") +
      (produits.length > 1 ? ` (+ ${produits.length - 1} autre${produits.length > 2 ? "s" : ""})` : "")
    : null;
  const enCours = f.statut !== "close";
  const couleur = enCours ? "#a3361f" : "#2f6a4f";

  let y = 190;
  const textes: string[] = [];
  for (const l of titre) {
    textes.push(`<text x="60" y="${y}" font-size="54" font-weight="700" fill="#14262b">${xml(l)}</text>`);
    y += 62;
  }
  if (marque !== "Sans marque" && marque !== "Marque non précisée") {
    textes.push(`<text x="60" y="${y + 4}" font-size="30" fill="#56686d">${xml(lignes(marque, largeurTexte + 8, 1)[0]!)}</text>`);
    y += 50;
  }
  y += 16;
  if (risque) {
    textes.push(`<text x="60" y="${y}" font-size="32" font-weight="700" fill="${couleur}">Risque : ${xml(lignes(risque, largeurTexte + 6, 1)[0]!)}</text>`);
    y += 46;
  }
  if (consigne && y < 500) {
    for (const l of lignes(consigne, largeurTexte + 10, 2)) {
      if (y > 520) break;
      textes.push(`<text x="60" y="${y}" font-size="28" fill="#33464b">${xml(l)}</text>`);
      y += 36;
    }
  }
  if (repere && y < 530) textes.push(`<text x="60" y="${Math.max(y + 6, 0)}" font-size="26" fill="#14262b">${xml(lignes(repere, largeurTexte + 14, 1)[0]!)}</text>`);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}" font-family="${POLICE}">
  <rect width="${L}" height="${H}" fill="#ffffff"/>
  <rect width="${L}" height="96" fill="${couleur}"/>
  <text x="60" y="62" font-size="36" font-weight="800" fill="#ffffff" letter-spacing="1">${enCours ? "RAPPEL DE PRODUIT" : "RAPPEL TERMINÉ"}</text>
  <text x="${L - 60}" y="60" font-size="26" fill="#ffffff" text-anchor="end">${xml(`Publié le ${dateLongue(f.publieLe)}`)}</text>
  ${image ? `<rect x="738" y="126" width="404" height="404" rx="14" fill="#ffffff" stroke="#d6e0e2" stroke-width="2"/>` : ""}
  ${textes.join("\n  ")}
  <rect y="${H - 72}" width="${L}" height="72" fill="#f1f4f4"/>
  <text x="60" y="${H - 26}" font-size="32" font-weight="800" fill="#0e4a57">rappelle.fr</text>
  <text x="${L - 60}" y="${H - 28}" font-size="26" fill="#33464b" text-anchor="end">Vérifiez votre produit : lot, date, code-barres</text>
</svg>`;

  let png = sharp(Buffer.from(svg));
  if (image) png = png.composite([{ input: image, left: 740, top: 128 }]);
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
