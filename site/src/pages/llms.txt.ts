// /llms.txt (proposition llmstxt.org) : présentation courte du site et de ses pages principales,
// pour les assistants IA. Une nouvelle page publique s'ajoute ici, comme dans sitemap.xml.ts.
import type { APIRoute } from "astro";
import { ligne } from "../lib/db.ts";
import { dateLongue, nombre, urlFiche } from "../lib/format.ts";
import { derniereMiseAJour } from "../lib/requetes.ts";
import { anneeBilanRecent } from "../lib/bilan.ts";

export const GET: APIRoute = async ({ site }) => {
  const base = site ?? new URL("https://rappelle.fr");
  const derniereAnnee = anneeBilanRecent();
  const lien = (chemin: string) => new URL(chemin, base).href;
  const [total, maj, derniere] = await Promise.all([
    ligne<{ n: number; enCours: number }>(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE statut = 'en_cours')::int AS "enCours" FROM fiche WHERE presente_dans_source`,
    ),
    derniereMiseAJour(),
    ligne<{ numero: string }>(`SELECT numero_fiche AS numero FROM fiche WHERE presente_dans_source ORDER BY date_publication DESC LIMIT 1`),
  ]);

  const texte = `# Rappelle

> Les rappels de produits en France, en clair. Rappelle reprend chaque jour les fiches officielles de RappelConso (DGCCRF, Licence Ouverte 2.0) et les explique : votre produit est-il concerné (code-barres, lot, date), que faire, quels risques pour la santé. Site indépendant et gratuit, sans lien avec l'administration ; la fiche officielle de RappelConso fait foi.

${nombre(total?.n ?? 0)} rappels publiés depuis 2021, dont ${nombre(total?.enCours ?? 0)} en cours${maj ? ` (mise à jour du ${dateLongue(maj)})` : ""}.

Chaque fiche${derniere ? ` (la plus récente : ${lien(urlFiche(derniere.numero))})` : ""} commence par une phrase qui résume le rappel : date, entreprise, produit, risque, zone de vente et consigne. Elle donne ensuite les codes-barres, lots et dates à comparer avec l'emballage, la consigne détaillée, le risque expliqué simplement, et le lien vers la fiche officielle.

## Pages principales

- [Produit rappelé : que faire ?](${lien("/que-faire")}) : vérifier si son produit est concerné, le rapporter ou le détruire, remboursement ou échange, que faire si on l'a consommé, comment signaler un problème. Conseils tirés de sources officielles citées.

- [Rappels en cours](${lien("/rappels")}) : liste filtrable par département, catégorie, risque, enseigne et période ; recherche par nom, marque ou code-barres (${lien("/rappels")}?q=…).
- [Catégories](${lien("/categories")}) : alimentation, bébés et enfants, véhicules, maison, appareils électriques…
- [Rappels par type de produit](${lien("/produits")}) : une page par produit souvent rappelé (${lien("/produits/merguez")}, poulet, fromage au lait cru, saumon, jouets, produits pour bébé…). Chacune commence par une phrase datée : combien de rappels sont en cours, et le plus récent.
- [Risques](${lien("/risques")}) : Listeria, salmonelle, allergènes non déclarés, botulisme… expliqués simplement, avec les rappels liés. Pour Listeria, salmonelle, botulisme, E. coli et allergènes non déclarés, un guide santé sourcé (Santé publique France, Institut Pasteur, Santé.fr) : symptômes et délai, personnes exposées, que faire si l'on a consommé le produit, bons gestes à la maison.
- [Marques](${lien("/marques")}) et [enseignes](${lien("/enseignes")}) : les rappels par marque et par magasin.
- [Rappels par département](${lien("/departements")}) : une page par département (${lien("/departements/973-guyane")}). Elle commence par une phrase datée : rappels en cours propres au département, à sa région, puis nationaux. Elle cite aussi les établissements du département qui ont fabriqué des produits rappelés et les enseignes concernées.
- [Carte des rappels locaux](${lien("/carte")}) : nombre de rappels limités à un département, rapporté à la population.
- [Près de chez moi](${lien("/pres-de-chez-moi")}) : les rappels en cours dans les magasins d'une commune.
- [Actualités](${lien("/actualites")}) : les articles de Rappelle (analyses et bilans des rappels) et un fil daté des affaires et des bilans du mois ; flux RSS ${lien("/actualites/flux.xml")}.
- [Affaires](${lien("/affaires")}) : les fiches d'un même incident réunies sur une page (même établissement agréé, publiées à moins de 30 jours d'intervalle) : réponse datée, comment reconnaître le produit grâce à la marque de salubrité, chronologie, marques, enseignes et liste des fiches. RappelConso publie ces fiches une à une.
- [Bilans annuels](${lien("/bilan")}) : une page par année depuis 2021 (${lien(`/bilan/${derniereAnnee}`)}), avec des chiffres calculés par Rappelle : nombre de rappels et écart avec l'année d'avant, risques en alimentation (dont la part de la Listeria), catégories, marques, enseignes, incidents qui ont donné le plus de fiches. Chaque page commence par une réponse datée et une liste « À retenir ». Un bilan par mois aussi (${lien(`/bilan/${derniereAnnee}/01`)}), comparé au même mois de l'année d'avant, avec les affaires du mois et les rappels locaux par département.

## Données

- [Flux RSS](${lien("/flux.xml")}) : les derniers rappels, filtrables avec les mêmes paramètres que la liste (${lien("/flux.xml?categorie=alimentation")}).
- [Données ouvertes](${lien("/donnees")}) : toutes les fiches depuis 2021 en un CSV (${lien("/donnees/rappels.csv")}) ou par année (${lien(`/bilan/${derniereAnnee}.csv`)}), et une API JSON sans clé (${lien("/api/rappels")}?depuis=AAAA-MM-JJ&jusqua=AAAA-MM-JJ), avec la marque et les enseignes reconnues, les établissements, la zone de vente et l'affaire de chaque fiche ; les affaires en CSV (${lien("/donnees/affaires.csv")}). Licence Ouverte 2.0.
- [Plan du site](${lien("/sitemap.xml")}) : toutes les fiches, avec leur date de mise à jour.

## À propos

- [Comment fonctionne Rappelle](${lien("/a-propos")}) : source, fréquence de mise à jour, limites.
- [Notre méthode](${lien("/methode")}) : comment les fiches sont lues (codes-barres, zone de vente, marques, enseignes, établissements), comment les chiffres sont calculés, définition des affaires et des bilans, sources des guides santé.
- [Mentions légales](${lien("/mentions-legales")}) : éditeur, hébergeur, sources et licences des données.
`;
  return new Response(texte, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
};
