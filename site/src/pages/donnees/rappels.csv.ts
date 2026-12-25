// Toutes les fiches depuis 2021, en un seul CSV (lib/export.ts). Le fichier est gardé une
// heure en mémoire : il compte environ 20 000 lignes.
import type { APIRoute } from "astro";
import { PREMIERE_ANNEE, aujourdhuiParis } from "../../lib/bilan.ts";
import { enCsv, fichesExport, reponseCsv } from "../../lib/export.ts";

let cache: { le: number; contenu: string } | null = null;

export const GET: APIRoute = async ({ site }) => {
  if (!cache || Date.now() - cache.le > 60 * 60 * 1000) {
    const demain = new Date(Date.parse(`${aujourdhuiParis()}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    const fiches = await fichesExport(`${PREMIERE_ANNEE}-01-01`, demain);
    cache = { le: Date.now(), contenu: enCsv(fiches, site ?? new URL("https://rappelle.fr")) };
  }
  return reponseCsv(cache.contenu, "rappels-produits-rappelle.csv");
};
