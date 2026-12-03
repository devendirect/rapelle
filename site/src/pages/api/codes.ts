// Rappels connus pour une liste de codes-barres : /api/codes?c=3017620422003,3274080005003
// Sert au scanner et à « Mes produits » : rappels RappelConso et alertes européennes
// Safety Gate. Les codes ne sont ni enregistrés ni journalisés.
import type { APIRoute } from "astro";
import { alertesEuropeParCodes, produitsOffParCodes, rappelsParCodes } from "../../lib/requetes.ts";

const MAX_CODES = 200;

export const GET: APIRoute = async ({ url }) => {
  const codes = (url.searchParams.get("c") ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter((c) => /^\d{8,14}$/.test(c))
    .slice(0, MAX_CODES);
  const [rappels, europe, produits] = await Promise.all([rappelsParCodes(codes), alertesEuropeParCodes(codes), produitsOffParCodes(codes)]);
  return new Response(JSON.stringify({ rappels, europe, produits }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=600" },
  });
};
