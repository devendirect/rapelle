// Miniature d'une photo officielle de rappel.conso.gouv.fr (voir lib/vignettes.ts).
// « ?taille=grande » : la photo entière, pour la fiche.
import type { APIRoute } from "astro";
import { servirVignette, taille } from "../../lib/vignettes.ts";

// Les photos officielles sont nommées par un UUID : rien d'autre n'est accepté.
const MOTIF_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const GET: APIRoute = async ({ params, url }) => {
  const id = (params.id ?? "").replace(/\.webp$/, "");
  if (!MOTIF_ID.test(id)) return new Response(null, { status: 404 });
  return servirVignette(id, `https://rappel.conso.gouv.fr/image/${id}.jpg`, taille(url));
};
