// Image de partage d'une affaire (lib/partage.ts) : /partage/affaire/2026-03-luna-food-fr-91-432-001.png
import type { APIRoute } from "astro";
import { imageAffaire } from "../../../lib/partage.ts";
import { reponsePng } from "../../../lib/partage-reponse.ts";

export const GET: APIRoute = async ({ params }) => reponsePng(/^[a-z0-9-]{3,80}$/.test(params.slug ?? "") ? await imageAffaire(params.slug!) : null);
