// Génère public/carte/departements.geojson pour la carte des départements.
//
// Source : contours administratifs Etalab (dérivés d'Admin Express, IGN),
// Licence Ouverte, version simplifiée à 1 000 m :
//   https://etalab-datasets.geo.data.gouv.fr/contours-administratifs/2024/geojson/departements-1000m.geojson
//
// Usage : node scripts/carte-departements.mjs <departements-1000m.geojson>
//
// On garde les 101 départements et on rapproche les cinq départements
// d'outre-mer dans des encarts à l'ouest de la Bretagne, comme sur les cartes
// officielles : la carte tient dans un seul cadre.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const [entree] = process.argv.slice(2);
if (!entree) throw new Error("Usage : node scripts/carte-departements.mjs <departements-1000m.geojson>");

// Centre de chaque encart (longitude, latitude), de haut en bas.
const ENCARTS = { "971": [-6.3, 48.3], "972": [-6.3, 47.0], "973": [-6.3, 45.6], "974": [-6.3, 44.2], "976": [-6.3, 42.9] };
const TAILLE = 1.05; // hauteur maximale d'un encart, en degrés de latitude

const geo = JSON.parse(readFileSync(entree, "utf8"));
const rad = (d) => (d * Math.PI) / 180;
const arrondi = (x) => Math.round(x * 1000) / 1000;

function points(geometrie) {
  const anneaux = geometrie.type === "Polygon" ? geometrie.coordinates : geometrie.coordinates.flat();
  return anneaux.flat();
}

function transformer(geometrie, f) {
  const anneau = (a) => a.map(([x, y]) => f(x, y));
  return geometrie.type === "Polygon"
    ? { type: "Polygon", coordinates: geometrie.coordinates.map(anneau) }
    : { type: "MultiPolygon", coordinates: geometrie.coordinates.map((p) => p.map(anneau)) };
}

const garder = (code) => /^(\d{2}|2A|2B|97[12346])$/.test(code);
const features = [];
for (const feature of geo.features) {
  const { code, nom } = feature.properties;
  if (!garder(code)) continue;
  let geometrie = feature.geometry;
  const encart = ENCARTS[code];
  if (encart) {
    const pts = points(geometrie);
    const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
    const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    // Largeur ramenée à la latitude d'arrivée pour garder les proportions.
    const ratio = Math.cos(rad(cy)) / Math.cos(rad(encart[1]));
    const echelle = Math.min(TAILLE / (y1 - y0), (TAILLE * 1.3) / ((x1 - x0) * ratio));
    geometrie = transformer(geometrie, (x, y) => [arrondi(encart[0] + (x - cx) * echelle * ratio), arrondi(encart[1] + (y - cy) * echelle)]);
  } else {
    geometrie = transformer(geometrie, (x, y) => [arrondi(x), arrondi(y)]);
  }
  features.push({ type: "Feature", id: features.length, properties: { code, nom }, geometry: geometrie });
}

mkdirSync(new URL("../public/carte/", import.meta.url), { recursive: true });
const sortie = new URL("../public/carte/departements.geojson", import.meta.url);
writeFileSync(sortie, JSON.stringify({ type: "FeatureCollection", features }));
console.log(`${features.length} départements écrits dans public/carte/departements.geojson`);
