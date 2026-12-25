// Image de partage d'un bilan du mois (lib/partage.ts) : /partage/bilan/2026/11.png
import type { APIRoute } from "astro";
import { imageBilanMois } from "../../../../lib/partage.ts";
import { reponsePng } from "../../../../lib/partage-reponse.ts";

export const GET: APIRoute = async ({ params }) => {
  const annee = /^\d{4}$/.test(params.annee ?? "") ? Number(params.annee) : NaN;
  const mois = /^\d{2}$/.test(params.mois ?? "") ? Number(params.mois) : NaN;
  return reponsePng(mois >= 1 && mois <= 12 && annee >= 2021 ? await imageBilanMois(annee, mois) : null);
};
