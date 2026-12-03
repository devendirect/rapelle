import type { APIRoute } from "astro";

// Les recherches ne sont pas à indexer : elles portent aussi un noindex.
export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\nDisallow: /rappels?q=\nDisallow: /api/\nDisallow: /mes-produits\n\nSitemap: ${new URL("/sitemap.xml", site ?? "https://rappelle.fr").href}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
