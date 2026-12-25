// Données du bilan d'une année : une ligne par fiche publiée cette année-là (lib/export.ts).
import type { APIRoute } from "astro";
import { anneesDisponibles } from "../../lib/bilan.ts";
import { enCsv, fichesExport, reponseCsv } from "../../lib/export.ts";

export const GET: APIRoute = async ({ params, site }) => {
  const annee = Number(params.annee);
  if (!/^\d{4}$/.test(params.annee ?? "") || !anneesDisponibles().includes(annee)) return new Response(null, { status: 404 });
  const fiches = await fichesExport(`${annee}-01-01`, `${annee + 1}-01-01`);
  return reponseCsv(enCsv(fiches, site ?? new URL("https://rappelle.fr")), `rappels-produits-${annee}-rappelle.csv`);
};
