// Flux RSS de la rubrique Actualités : articles et brèves (affaires, bilans), 40 au plus.
import type { APIRoute } from "astro";
import { journal } from "../../lib/actualites.ts";

const xml = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

export const GET: APIRoute = async ({ site }) => {
  const base = site ?? new URL("https://rappelle.fr");
  const items = (await journal())
    .slice(0, 40)
    .map((e) => {
      const lien = new URL(e.href, base).href;
      // Une affaire garde la même page en grandissant : le jour fait partie de l'identifiant.
      const guid = e.type === "article" ? lien : `${lien}#${e.jour}`;
      return `    <item>
      <title>${xml(e.titre)}</title>
      <link>${xml(lien)}</link>
      <guid isPermaLink="${e.type === "article"}">${xml(guid)}</guid>
      <pubDate>${new Date(`${e.jour}T08:00:00Z`).toUTCString()}</pubDate>
      <category>${xml(e.genre)}</category>
      <description>${xml(e.texte)}</description>
    </item>`;
    })
    .join("\n");
  const corps = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Rappelle : actualités des rappels de produits</title>
    <link>${xml(new URL("/actualites", base).href)}</link>
    <atom:link href="${xml(new URL("/actualites/flux.xml", base).href)}" rel="self" type="application/rss+xml" />
    <description>Analyses, bilans du mois et affaires qui ont donné plusieurs rappels de produits, par Rappelle.</description>
    <language>fr</language>
${items}
  </channel>
</rss>
`;
  return new Response(corps, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=1800" } });
};
