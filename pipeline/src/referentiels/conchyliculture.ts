// Zones de production conchylicole (huîtres, moules, palourdes…) : code
// (« 13.06.01 »), nom, classement sanitaire par groupe de coquillages et
// contour. Source : Sandre / Système d'information sur l'eau, d'après les
// arrêtés préfectoraux, Licence Ouverte. Service WFS : le GeoJSON n'est servi
// qu'en version 1.1.0.

export const URL_ZONES_CONCHYLICOLES =
  "https://services.sandre.eaufrance.fr/geo/zcy?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&typename=ZoneProdConchy&SRSNAME=EPSG:4326&OUTPUTFORMAT=application%2Fjson%3B%20subtype%3Dgeojson";

type Point = [number, number];
type Anneau = Point[];
export type Geometrie = { type: "Polygon"; coordinates: Anneau[] } | { type: "MultiPolygon"; coordinates: Anneau[][] };

export interface ZoneConchylicole {
  code: string;
  nom: string;
  nomNormalise: string;
  departement: string | null;
  /** Classement par groupe : 1 gastéropodes, oursins ; 2 bivalves fouisseurs (palourdes, coques) ; 3 bivalves non fouisseurs (huîtres, moules). */
  classements: [string | null, string | null, string | null];
  arrete: string | null;
  arreteUrl: string | null;
  geometrie: Geometrie | null;
}

/** Forme de comparaison des noms : minuscules, sans accents ni ponctuation. */
export function normaliserNomZone(t: string): string {
  return t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Distance d'un point au segment [a, b], en degrés (suffisant à cette échelle).
function distanceSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  const x = a[0] + t * dx - p[0];
  const y = a[1] + t * dy - p[1];
  return Math.sqrt(x * x + y * y);
}

/** Simplification de Douglas-Peucker (itérative), puis arrondi à 5 décimales (environ 1 m). */
export function simplifierAnneau(anneau: Anneau, tolerance: number): Anneau {
  if (anneau.length <= 4) return anneau.map(([x, y]) => [arrondi(x), arrondi(y)]);
  const garder = new Uint8Array(anneau.length);
  garder[0] = 1;
  garder[anneau.length - 1] = 1;
  const pile: [number, number][] = [[0, anneau.length - 1]];
  while (pile.length > 0) {
    const [debut, fin] = pile.pop()!;
    let max = 0;
    let indice = -1;
    for (let i = debut + 1; i < fin; i++) {
      const d = distanceSegment(anneau[i]!, anneau[debut]!, anneau[fin]!);
      if (d > max) {
        max = d;
        indice = i;
      }
    }
    if (indice > 0 && max > tolerance) {
      garder[indice] = 1;
      pile.push([debut, indice], [indice, fin]);
    }
  }
  const resultat = anneau.filter((_, i) => garder[i]).map(([x, y]) => [arrondi(x), arrondi(y)] as Point);
  // Un anneau doit garder au moins 4 points (3 sommets + fermeture).
  return resultat.length >= 4 ? resultat : anneau.slice(0, 4).map(([x, y]) => [arrondi(x), arrondi(y)]);
}

const arrondi = (x: number) => Math.round(x * 1e5) / 1e5;

export function simplifierGeometrie(g: Geometrie, tolerance = 0.0003): Geometrie {
  return g.type === "Polygon"
    ? { type: "Polygon", coordinates: g.coordinates.map((a) => simplifierAnneau(a, tolerance)) }
    : { type: "MultiPolygon", coordinates: g.coordinates.map((p) => p.map((a) => simplifierAnneau(a, tolerance))) };
}

interface FeatureSandre {
  properties: Record<string, string | null>;
  geometry: Geometrie | null;
}

const texte = (v: string | null | undefined) => (v && v.trim().length > 0 ? v.trim() : null);

export function lireZones(geojson: { features: FeatureSandre[] }): ZoneConchylicole[] {
  return geojson.features.flatMap((f) => {
    const p = f.properties;
    const code = texte(p.CdZCY);
    const nom = texte(p.LbZCY);
    if (!code || !nom) return [];
    return [
      {
        code,
        nom,
        nomNormalise: normaliserNomZone(nom),
        departement: texte(p.DepAdmiZCY),
        classements: [texte(p.ValClasGP1), texte(p.ValClasGP2), texte(p.ValClasGP3)],
        arrete: texte(p.DatePubliTextReglem),
        arreteUrl: texte(p.URLTexteReglem),
        geometrie: f.geometry ? simplifierGeometrie(f.geometry) : null,
      },
    ];
  });
}
