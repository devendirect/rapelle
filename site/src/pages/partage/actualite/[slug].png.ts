// Image de partage d'un article de la rubrique Actualités (lib/partage.ts).
import type { APIRoute } from "astro";
import { imageArticle } from "../../../lib/partage.ts";
import { reponsePng } from "../../../lib/partage-reponse.ts";

export const GET: APIRoute = async ({ params }) => reponsePng(/^[\w-]{3,100}$/.test(params.slug ?? "") ? await imageArticle(params.slug!) : null);
