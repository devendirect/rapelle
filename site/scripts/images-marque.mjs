// Génère les icônes PNG du logo (écran d'accueil du téléphone) à partir du
// symbole SVG. À relancer si le logo ou la couleur principale change :
//   node scripts/images-marque.mjs
import sharp from "sharp";
import { fileURLToPath } from "node:url";

const PRUNE = "#0e4a57";
// Symbole, version « moyenne » (même dessin que l'en-tête du site).
const symbole = (couleur) =>
  `<g fill="none" stroke="${couleur}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.6 6.6H11.4L3.8 16l7.6 9.4H26a3.2 3.2 0 0 0 3.2-3.2V9.8A3.2 3.2 0 0 0 26 6.6H20.6"/><path d="M24.4 2.8 20.6 6.6l3.8 3.8"/></g><circle cx="11.6" cy="16" r="2.5" fill="${couleur}"/>`;

// Carré plein (iOS arrondit lui-même les coins), symbole à 60 % de la largeur.
const icone = (taille) => {
  const s = taille * 0.6;
  const o = (taille - s) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${taille}" height="${taille}"><rect width="100%" height="100%" fill="${PRUNE}"/><svg x="${o}" y="${o}" width="${s}" height="${s}" viewBox="0 0 32 32">${symbole("#fff")}</svg></svg>`;
};

for (const [fichier, taille] of [["apple-touch-icon.png", 180], ["icon-512.png", 512]]) {
  await sharp(Buffer.from(icone(taille))).png().toFile(fileURLToPath(new URL(`../public/${fichier}`, import.meta.url)));
  console.log(fichier);
}
