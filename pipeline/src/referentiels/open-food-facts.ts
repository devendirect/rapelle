// Open Food Facts : base collaborative de produits (ODbL pour les données,
// CC BY-SA pour les photos). On n'en garde que les produits dont le
// code-barres figure dans nos rappels, pour compléter les fiches : nom propre,
// marque, quantité, photo, allergènes, codes emballeur.
// Lecture de l'export complet (JSONL compressé, un produit par ligne),
// téléchargeable sans compte : https://static.openfoodfacts.org/data/openfoodfacts-products.jsonl.gz

export interface ProduitOff {
  gtin: string;
  nom: string | null;
  nomGenerique: string | null;
  marque: string | null;
  quantite: string | null;
  image: string | null;
  categories: string[];
  allergenes: string[];
  traces: string[];
  ingredients: string | null;
  codesEmballeur: string[];
  majSource: Date | null;
}

type Brut = Record<string, unknown>;

const texte = (v: unknown): string | null => (typeof v === "string" && v.trim().length > 0 ? v.trim().replace(/\s+/g, " ") : null);
const liste = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0) : []);

/** Code-barres de l'export → forme GTIN-14 de notre base (null si ce n'est pas un code de 8 à 14 chiffres). */
export function gtinOff(code: unknown): string | null {
  if (typeof code !== "string" || !/^\d{8,14}$/.test(code) || /^0+$/.test(code)) return null;
  return code.padStart(14, "0");
}

/**
 * Adresse de la photo de face. L'export ne donne pas toujours l'adresse toute
 * faite : on la reconstruit depuis la description des images (règle d'Open
 * Food Facts : code complété à 13 chiffres et découpé 3/3/3/reste).
 */
export function imageDeFace(p: Brut): string | null {
  const directe = texte(p.image_front_small_url) ?? texte(p.image_front_url);
  if (directe) return directe.replace(/\.(100|200)\.jpg$/, ".400.jpg");
  const code = texte(p.code);
  const images = p.images as Record<string, unknown> | undefined;
  if (!code || !images) return null;
  const chemin = code.length <= 8 ? code : code.padStart(13, "0").replace(/^(\d{3})(\d{3})(\d{3})(\d+)$/, "$1/$2/$3/$4");
  const adresse = (langue: string, rev: string | number) =>
    `https://images.openfoodfacts.org/images/products/${chemin}/front_${langue}.${rev}.400.jpg`;

  // Format actuel de l'export : images.selected.front.<langue>.rev.
  const selection = (images.selected as { front?: Record<string, { rev?: string | number }> } | undefined)?.front;
  if (selection) {
    const langue = ["fr", "en"].find((l) => selection[l]?.rev !== undefined) ?? Object.keys(selection).find((l) => selection[l]?.rev !== undefined);
    if (langue) return adresse(langue, selection[langue]!.rev!);
  }
  // Ancien format : images.front_<langue>.rev.
  const anciennes = images as Record<string, { rev?: string | number }>;
  const cle = ["front_fr", "front_en"].find((k) => anciennes[k]?.rev !== undefined) ?? Object.keys(anciennes).find((k) => /^front_[a-z]{2}$/.test(k) && anciennes[k]?.rev !== undefined);
  return cle ? adresse(cle.slice(6), anciennes[cle]!.rev!) : null;
}

/** Produit de l'export → ce que nous gardons (null si le code-barres est inexploitable). */
export function lireProduit(p: Brut): ProduitOff | null {
  const gtin = gtinOff(p.code);
  if (!gtin) return null;
  const maj = typeof p.last_modified_t === "number" ? new Date(p.last_modified_t * 1000) : null;
  return {
    gtin,
    nom: texte(p.product_name_fr) ?? texte(p.product_name),
    nomGenerique: texte(p.generic_name_fr) ?? texte(p.generic_name),
    marque: texte(p.brands)?.split(",")[0]?.trim() ?? null,
    quantite: texte(p.quantity),
    image: imageDeFace(p),
    categories: liste(p.categories_tags).slice(0, 20),
    allergenes: liste(p.allergens_tags),
    traces: liste(p.traces_tags),
    ingredients: texte(p.ingredients_text_fr) ?? texte(p.ingredients_text),
    codesEmballeur: liste(p.emb_codes_tags),
    majSource: maj && !Number.isNaN(maj.getTime()) ? maj : null,
  };
}

/** Code-barres d'une ligne de l'export, lu sans analyser tout le JSON (des millions de lignes). */
export function codeDeLaLigne(ligne: string): string | null {
  // Chaque ligne de l'export commence par l'identifiant, qui est le code-barres.
  const id = /^\{"_id":"(\d{8,14})"/.exec(ligne);
  if (id) return id[1]!.padStart(14, "0");
  const m = /"code"\s*:\s*"(\d{8,14})"/.exec(ligne);
  return m ? m[1]!.padStart(14, "0") : null;
}
