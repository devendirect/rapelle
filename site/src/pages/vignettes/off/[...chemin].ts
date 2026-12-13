// Miniature d'une photo de face Open Food Facts (CC BY-SA, voir lib/vignettes.ts).
// Seuls les chemins de photos de face sont acceptés : le site ne relaie rien d'autre.
// « ?taille=grande » : la photo entière, pour la fiche.
import type { APIRoute } from "astro";
import { MOTIF_CHEMIN_OFF, servirVignette, taille } from "../../../lib/vignettes.ts";

export const GET: APIRoute = async ({ params, url }) => {
  const chemin = params.chemin ?? "";
  if (!MOTIF_CHEMIN_OFF.test(chemin)) return new Response(null, { status: 404 });
  return servirVignette(`off-${chemin.replace(/[/.]/g, "-")}`, `https://images.openfoodfacts.org/images/products/${chemin}`, taille(url));
};
