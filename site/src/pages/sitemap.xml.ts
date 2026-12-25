// Plan du site : pages fixes, listes de référence et toutes les fiches
// (environ 20 000, sous la limite de 50 000 adresses par fichier).
import type { APIRoute } from "astro";
import { lignes } from "../lib/db.ts";
import { urlEtablissement, urlFiche } from "../lib/format.ts";
import { articles } from "../lib/actualites.ts";
import { affaires } from "../lib/affaires.ts";
import { moisDisponibles, moisIndexable } from "../lib/bilan-mois.ts";
import { anneesDisponibles, bilanIndexable } from "../lib/bilan.ts";
import { SEUIL_PAGE_PRODUIT } from "../lib/produits.ts";
import { chiffresDepartements, chiffresProduits, departementIndexable } from "../lib/requetes.ts";

export const GET: APIRoute = async ({ site }) => {
  const base = site ?? new URL("https://rappelle.fr");
  const [fiches, categories, risques, marques, enseignes, etablissements, produits, departements, listeAffaires, listeArticles] = await Promise.all([
    // Dernière version observée du contenu (un instantané par changement de la source).
    lignes<{ numero: string; maj: Date }>(
      `SELECT f.numero_fiche AS numero, greatest(f.date_publication, max(s.observe_a)) AS maj
       FROM fiche f LEFT JOIN fiche_snapshot s ON s.fiche_id = f.id
       WHERE f.presente_dans_source GROUP BY f.id ORDER BY f.date_publication DESC`,
    ),
    lignes<{ slug: string }>(`SELECT slug FROM categorie ORDER BY slug`),
    lignes<{ slug: string }>(`SELECT DISTINCT r.slug FROM risque r JOIN fiche_risque fr ON fr.risque_id = r.id ORDER BY 1`),
    lignes<{ slug: string }>(`SELECT DISTINCT m.slug FROM marque m JOIN fiche f ON f.marque_id = m.id ORDER BY 1`),
    lignes<{ slug: string }>(
      `SELECT DISTINCT e.slug FROM enseigne e JOIN fiche_enseigne fe ON fe.enseigne_id = e.id WHERE e.type = 'enseigne' ORDER BY 1`,
    ),
    // Établissements cités par au moins deux rappels (une page à un seul rappel répète la fiche).
    lignes<{ agrement: string }>(
      `SELECT a AS agrement FROM fiche, unnest(agrements) a WHERE presente_dans_source GROUP BY 1 HAVING count(*) >= 2 ORDER BY 1`,
    ),
    // Pages par type de produit publiées (au-dessus du seuil), datées du dernier rappel.
    chiffresProduits(),
    // Pages par département qui ont un contenu propre (les autres sont en noindex).
    chiffresDepartements(),
    // Affaires : fiches d'un même incident, datées de leur dernière fiche.
    affaires(),
    // Articles publiés de la rubrique Actualités.
    articles(),
  ]);
  const url = (chemin: string, maj?: Date) =>
    `<url><loc>${new URL(chemin, base).href}</loc>${maj ? `<lastmod>${new Date(maj).toISOString().slice(0, 10)}</lastmod>` : ""}</url>`;
  const corps = [
    url("/"),
    url("/rappels"),
    url("/categories"),
    url("/produits"),
    url("/departements"),
    url("/risques"),
    url("/marques"),
    url("/enseignes"),
    url("/que-faire"),
    url("/a-propos"),
    url("/methode"),
    url("/donnees"),
    url("/confidentialite"),
    url("/mentions-legales"),
    url("/carte"),
    url("/scanner"),
    url("/pres-de-chez-moi"),
    url("/bilan"),
    url("/affaires"),
    url("/actualites", listeArticles[0] && (listeArticles[0].data.maj ?? listeArticles[0].data.date)),
    ...listeArticles.map((x) => url(`/actualites/${x.id}`, x.data.maj ?? x.data.date)),
    ...listeAffaires.map((a) => url(`/affaires/${a.slug}`, new Date(`${a.fin}T12:00:00Z`))),
    // Bilans annuels (celui de l'année en cours à partir du 1er mars).
    ...anneesDisponibles().filter(bilanIndexable).map((a) => url(`/bilan/${a}`)),
    // Bilans mensuels : seulement les mois terminés.
    ...moisDisponibles().filter(([a, m]) => moisIndexable(a, m)).map(([a, m]) => url(`/bilan/${a}/${String(m).padStart(2, "0")}`)),
    ...categories.map((c) => url(`/categories/${c.slug}`)),
    ...departements.filter(departementIndexable).map((d) => url(`/departements/${d.slug}`)),
    ...produits.filter((p) => p.n >= SEUIL_PAGE_PRODUIT).map((p) => url(`/produits/${p.slug}`, p.dernier ?? undefined)),
    ...risques.map((r) => url(`/risques/${r.slug}`)),
    ...marques.map((m) => url(`/marques/${m.slug}`)),
    ...enseignes.map((e) => url(`/enseignes/${e.slug}`)),
    ...etablissements.map((e) => url(urlEtablissement(e.agrement))),
    ...fiches.map((f) => url(urlFiche(f.numero), f.maj)),
  ].join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${corps}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } },
  );
};
