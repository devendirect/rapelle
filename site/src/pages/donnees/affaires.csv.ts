// Les affaires (fiches d'un même établissement publiées en série, lib/affaires.ts), en CSV.
// Chaque fiche du fichier rappels.csv renvoie à sa ligne par la colonne « affaire ».
import type { APIRoute } from "astro";
import { affaires } from "../../lib/affaires.ts";
import { affairesEnCsv, reponseCsv } from "../../lib/export.ts";

export const GET: APIRoute = async ({ site }) =>
  reponseCsv(affairesEnCsv(await affaires(), site ?? new URL("https://rappelle.fr")), "affaires-rappelle.csv");
