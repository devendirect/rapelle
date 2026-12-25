// API en lecture des rappels : /api/rappels?depuis=2026-12-01&jusqua=2026-12-31&limite=500
// Mêmes champs que le CSV de la page Données, en JSON. Par défaut, les 30 derniers jours.
// Ouverte à tous les sites (CORS), sans clé ; données sous Licence Ouverte 2.0.
import type { APIRoute } from "astro";
import { aujourdhuiParis } from "../../lib/bilan.ts";
import { fichesExport } from "../../lib/export.ts";
import { urlFiche } from "../../lib/format.ts";

const LIMITE_MAX = 1000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const decaler = (jour: string, jours: number) => new Date(Date.parse(`${jour}T12:00:00Z`) + jours * 86_400_000).toISOString().slice(0, 10);

export const GET: APIRoute = async ({ url, site }) => {
  const aujourdhui = aujourdhuiParis();
  const depuis = url.searchParams.get("depuis") ?? decaler(aujourdhui, -30);
  const jusqua = url.searchParams.get("jusqua") ?? aujourdhui;
  const limite = Math.min(LIMITE_MAX, Math.max(1, Number(url.searchParams.get("limite") ?? LIMITE_MAX) || LIMITE_MAX));
  const entetes = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=600",
    "Access-Control-Allow-Origin": "*",
  };
  if (!DATE.test(depuis) || !DATE.test(jusqua) || Number.isNaN(Date.parse(depuis)) || Number.isNaN(Date.parse(jusqua))) {
    return new Response(JSON.stringify({ erreur: "depuis et jusqua doivent être des dates AAAA-MM-JJ" }), { status: 400, headers: entetes });
  }
  const base = site ?? new URL("https://rappelle.fr");
  const fiches = await fichesExport(depuis, decaler(jusqua, 1), limite);
  return new Response(
    JSON.stringify({
      source: "Rappelle, d'après RappelConso (DGCCRF)",
      licence: "Licence Ouverte 2.0",
      documentation: new URL("/donnees", base).href,
      depuis,
      jusqua,
      nombre: fiches.length,
      tronque: fiches.length === limite,
      rappels: fiches.map((f) => ({ ...f, url: new URL(urlFiche(f.numero), base).href })),
    }),
    { headers: entetes },
  );
};
