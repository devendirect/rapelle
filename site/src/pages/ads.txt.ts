import type { APIRoute } from "astro";
import { ADSENSE_CLIENT } from "../lib/config.ts";

// ads.txt : déclare Google comme seul vendeur autorisé des espaces publicitaires du site.
// Sans ce fichier, AdSense limite les annonces affichées.
export const GET: APIRoute = () => {
  if (!ADSENSE_CLIENT) return new Response("Not found", { status: 404 });
  const editeur = ADSENSE_CLIENT.replace(/^ca-/, "");
  return new Response(`google.com, ${editeur}, DIRECT, f08c47fec0942fa0\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" },
  });
};
