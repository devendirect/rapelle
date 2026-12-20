// Flux RSS des derniers rappels, avec les mêmes filtres que /rappels :
//   /flux.xml?dep=33&local=1, /flux.xml?enseigne=leclerc, /flux.xml?marque=adelie,
//   /flux.xml?categorie=alimentation&risque=listeria-monocytogenes, /flux.xml?etablissement=29019001
// Une alerte sans compte ni donnée personnelle : n'importe quel lecteur de flux
// (ou service qui transforme un flux en e-mail) suffit.
import type { APIRoute } from "astro";
import { accentuer, dictionnaireAccents } from "../lib/accents.ts";
import { libelleProduit, libelleZone, nomCategorie, nomMarque, urlFiche } from "../lib/format.ts";
import { typeProduit } from "../lib/produits.ts";
import { listeRappels, type Filtres } from "../lib/requetes.ts";

const xml = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
const slug = (v: string | null) => (v && /^[a-z0-9-]{1,80}$/.test(v) ? v : undefined);

export const GET: APIRoute = async ({ url, site }) => {
  const u = url.searchParams;
  const dep = u.get("dep") && /^(\d{2,3}|2A|2B)$/i.test(u.get("dep")!) ? u.get("dep")!.toUpperCase() : undefined;
  const filtres: Filtres = {
    statut: "tous",
    periode: "tout",
    tri: "recent",
    page: 1,
    categorie: slug(u.get("categorie")),
    risque: slug(u.get("risque")),
    marque: slug(u.get("marque")),
    produit: typeProduit(u.get("produit") ?? "")?.slug,
    enseigne: slug(u.get("enseigne")),
    departement: dep,
    localSeulement: u.get("local") === "1" && !!dep,
    etablissement: /^(\d{2}|2A|2B)\d{6}$/.test(u.get("etablissement") ?? "") ? u.get("etablissement")! : undefined,
  };
  const [resultat, dico] = await Promise.all([listeRappels(filtres), dictionnaireAccents()]);
  const base = site ?? new URL("https://rappelle.fr");
  const requete = u.toString();
  const page = new URL(`/rappels${requete ? `?${requete}` : ""}`, base).href;
  // Adresse du flux construite sur le domaine public : derrière le proxy, url.href vaut http://localhost:…
  const soiMeme = new URL(`/flux.xml${requete ? `?${requete}` : ""}`, base).href;
  const morceaux = [
    filtres.categorie && nomCategorie(filtres.categorie),
    filtres.marque && `marque ${filtres.marque}`,
    filtres.produit && typeProduit(filtres.produit)?.nom.toLowerCase(),
    filtres.enseigne && `enseigne ${filtres.enseigne}`,
    dep && `département ${dep}`,
    filtres.etablissement && `établissement ${filtres.etablissement}`,
  ].filter(Boolean);
  const titre = `Rappelle : rappels de produits${morceaux.length > 0 ? ` (${morceaux.join(", ")})` : ""}`;

  const items = resultat.rappels
    .map((r) => {
      const lien = new URL(urlFiche(r.numero), base).href;
      const resume = [
        nomMarque(r.marque, r.marqueTexte),
        r.risque,
        r.franceEntiere ? "vendu partout en France" : libelleZone(r.zone, r.departements, r.regions),
        r.statut === "close" ? "rappel clos" : null,
      ]
        .filter(Boolean)
        .join(", ");
      return `    <item>
      <title>${xml(libelleProduit(accentuer(r.libelle, dico)))}</title>
      <link>${xml(lien)}</link>
      <guid isPermaLink="true">${xml(lien)}</guid>
      <pubDate>${new Date(r.publieLe).toUTCString()}</pubDate>
      <description>${xml(resume)}</description>
    </item>`;
    })
    .join("\n");

  const corps = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(titre)}</title>
    <link>${xml(page)}</link>
    <atom:link href="${xml(soiMeme)}" rel="self" type="application/rss+xml" />
    <description>Les derniers rappels de produits publiés par RappelConso, repris par Rappelle.</description>
    <language>fr</language>
${items}
  </channel>
</rss>
`;
  return new Response(corps, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=900" } });
};
