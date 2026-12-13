// Miniatures servies par Rappelle au lieu des photos d'origine (rappel.conso.gouv.fr,
// Open Food Facts) : 112 × 112 px en WebP, quelques Ko. Générées à la première
// demande puis gardées sur disque ; le dossier se règle avec VIGNETTES_DIR (par
// défaut .cache/vignettes).
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const DOSSIER = process.env.VIGNETTES_DIR ?? join(process.cwd(), ".cache", "vignettes");
const TAILLE = 112;
const ENTETES = { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" };

/** « petite » : carré de 112 px recadré (listes). « grande » : photo entière, 600 px au plus (fiche). */
export type Taille = "petite" | "grande";
export const taille = (url: URL): Taille => (url.searchParams.get("taille") === "grande" ? "grande" : "petite");

/**
 * Renvoie la miniature `cle` (nom de fichier sûr, déjà validé par l'appelant),
 * en la fabriquant depuis `source` si elle n'existe pas encore.
 */
export async function servirVignette(cle: string, source: string, format: Taille = "petite"): Promise<Response> {
  const fichier = join(DOSSIER, `${cle}${format === "grande" ? "-grande" : ""}.webp`);
  try {
    return new Response(await readFile(fichier), { headers: ENTETES });
  } catch {
    // Pas encore générée.
  }

  let origine: Response;
  try {
    origine = await fetch(source, { headers: { "User-Agent": "Rappelle (vignettes)" }, signal: AbortSignal.timeout(8000) });
  } catch {
    return new Response(null, { status: 502 });
  }
  if (!origine.ok) return new Response(null, { status: origine.status === 404 ? 404 : 502 });

  try {
    const image = await (
      format === "grande"
        ? sharp(Buffer.from(await origine.arrayBuffer())).rotate().resize(600, 600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 })
        : sharp(Buffer.from(await origine.arrayBuffer())).rotate().resize(TAILLE, TAILLE, { fit: "cover" }).webp({ quality: 72 })
    ).toBuffer();
    await mkdir(DOSSIER, { recursive: true });
    // Écriture puis renommage : deux demandes simultanées ne lisent jamais un fichier à moitié écrit.
    const temporaire = `${fichier}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temporaire, image);
    await rename(temporaire, fichier);
    return new Response(image, { headers: ENTETES });
  } catch {
    return new Response(null, { status: 502 });
  }
}

/** Photo de face Open Food Facts : chemin après /images/products/ (« 301/762/042/2003/front_fr.12.400.jpg »). */
export const MOTIF_CHEMIN_OFF = /^(\d{3}\/\d{3}\/\d{3}\/\d+|\d{8})\/front_[a-z]{2}\.\d+\.400\.jpg$/;

/** Adresse de miniature pour une photo, ou la photo telle quelle si elle ne vient pas d'une source connue. */
export function urlVignette(src: string, format: Taille = "petite"): string {
  const suffixe = format === "grande" ? "?taille=grande" : "";
  const officielle = /^https:\/\/rappel\.conso\.gouv\.fr\/image\/([0-9a-f-]{36})\.jpg$/i.exec(src)?.[1];
  if (officielle) return `/vignettes/${officielle.toLowerCase()}.webp${suffixe}`;
  const off = /^https:\/\/images\.openfoodfacts\.org\/images\/products\/(.+)$/.exec(src)?.[1];
  if (off && MOTIF_CHEMIN_OFF.test(off)) return `/vignettes/off/${off}${suffixe}`;
  return src;
}
