// Rubrique Actualités : les articles écrits à la main (src/content/actualites/*.md) et des
// brèves tirées des données, qui renvoient vers les pages existantes (affaires, bilans) au lieu
// d'en créer de nouvelles : pas de page en double pour les moteurs.
import { getCollection, type CollectionEntry } from "astro:content";
import { affaires, nomAffaireDansPhrase } from "./affaires.ts";
import { anneesDisponibles, aujourdhuiParis, bilanIndexable } from "./bilan.ts";
import { moisIndexable } from "./bilan-mois.ts";
import { lignes } from "./db.ts";
import { nombre } from "./format.ts";

export type Article = CollectionEntry<"actualites">;

export interface Entree {
  type: "article" | "affaire" | "bilan";
  /** Jour de publication, « AAAA-MM-JJ ». */
  jour: string;
  genre: string;
  titre: string;
  texte: string;
  href: string;
}

/** Les brèves remontent sur 12 mois ; au-delà, les pages Affaires et Bilans prennent le relais. */
const FENETRE_MOIS = 12;
const DUREE_CACHE = 60 * 60 * 1000;
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const jourDe = (d: Date) => d.toISOString().slice(0, 10);

/** Articles publiés (date passée, pas en brouillon ; les brouillons restent visibles en développement), le plus récent d'abord. */
export async function articles(): Promise<Article[]> {
  const aujourdhui = aujourdhuiParis();
  const tous = await getCollection("actualites", ({ data }) => import.meta.env.DEV || (!data.brouillon && jourDe(data.date) <= aujourdhui));
  return tous.sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id));
}

export async function article(slug: string): Promise<Article | null> {
  return (await articles()).find((a) => a.id === slug) ?? null;
}

let cache: { le: number; breves: Entree[] } | null = null;

/** Nombre de fiches par mois (« AAAA-MM »), sur la fenêtre et l'année d'avant pour comparer. */
async function fichesParMois(depuis: string): Promise<Map<string, number>> {
  const rangs = await lignes<{ mois: string; n: number }>(
    `SELECT to_char(date_publication AT TIME ZONE 'Europe/Paris', 'YYYY-MM') AS mois, count(*)::int AS n
     FROM fiche WHERE presente_dans_source AND date_publication >= ($1::date)::timestamp AT TIME ZONE 'Europe/Paris'
     GROUP BY 1`,
    [depuis],
  );
  return new Map(rangs.map((r) => [r.mois, r.n]));
}

/** Brèves tirées des données : affaires mises à jour et bilans publiés, la plus récente d'abord. */
export async function breves(): Promise<Entree[]> {
  if (cache && Date.now() - cache.le < DUREE_CACHE) return cache.breves;
  const aujourdhui = aujourdhuiParis();
  const [a, m] = aujourdhui.split("-").map(Number) as [number, number];
  const limite = `${new Date(Date.UTC(a, m - 1 - FENETRE_MOIS, 1)).toISOString().slice(0, 7)}-01`;
  const [liste, parMois] = await Promise.all([affaires(), fichesParMois(`${Number(limite.slice(0, 4)) - 1}${limite.slice(4)}`)]);
  const resultat: Entree[] = [];

  for (const af of liste) {
    if (af.fin < limite) continue;
    const lieu = af.commune ? `${af.commune} (${af.departement})` : `département ${af.departement}`;
    resultat.push({
      type: "affaire",
      jour: af.fin,
      genre: "Affaire",
      titre: `${nombre(af.n)} rappels liés à ${nomAffaireDansPhrase(af)}`,
      texte:
        `${af.risque ? `${af.risque.nom}, ` : ""}${lieu} : ` +
        (af.debut !== af.fin ? `fiches publiées du ${jourLisible(af.debut)} au ${jourLisible(af.fin)}.` : `fiches publiées le ${jourLisible(af.fin)}.`) +
        (af.active ? " Affaire récente : vérifiez vos produits." : ""),
      href: `/affaires/${af.slug}`,
    });
  }

  for (let i = 1; i <= FENETRE_MOIS; i++) {
    const d = new Date(Date.UTC(a, m - 1 - i, 1));
    const annee = d.getUTCFullYear();
    const mois = d.getUTCMonth() + 1;
    if (!moisIndexable(annee, mois)) continue;
    const cle = `${annee}-${String(mois).padStart(2, "0")}`;
    const n = parMois.get(cle) ?? 0;
    const avant = parMois.get(`${annee - 1}-${String(mois).padStart(2, "0")}`);
    const ecart = avant ? Math.round(((n - avant) / avant) * 100) : null;
    resultat.push({
      type: "bilan",
      jour: `${new Date(Date.UTC(annee, mois, 1)).toISOString().slice(0, 10)}`,
      genre: "Bilan du mois",
      titre: `${nombre(n)} rappels de produits en ${MOIS[mois - 1]} ${annee}`,
      texte:
        (ecart === null ? "" : ecart === 0 ? `Autant qu'en ${MOIS[mois - 1]} ${annee - 1}. ` : `${ecart > 0 ? "+" : ""}${ecart} % par rapport à ${MOIS[mois - 1]} ${annee - 1}. `) +
        "Catégories, risques, affaires et rappels locaux par département.",
      href: `/bilan/${annee}/${String(mois).padStart(2, "0")}`,
    });
  }

  for (const annee of anneesDisponibles()) {
    const jour = annee < Number(aujourdhui.slice(0, 4)) ? `${annee + 1}-01-01` : `${annee}-03-01`;
    if (!bilanIndexable(annee) || jour < limite) continue;
    resultat.push({
      type: "bilan",
      jour,
      genre: "Bilan annuel",
      titre: `Le bilan des rappels de produits ${annee}`,
      texte: "Les risques, les catégories, les marques, les enseignes et les incidents les plus étendus de l'année.",
      href: `/bilan/${annee}`,
    });
  }

  resultat.sort((x, y) => y.jour.localeCompare(x.jour));
  cache = { le: Date.now(), breves: resultat };
  return resultat;
}

/** Le fil complet : articles et brèves, le plus récent d'abord. À égalité de jour, l'article d'abord. */
export async function journal(): Promise<Entree[]> {
  const [arts, brs] = await Promise.all([articles(), breves()]);
  const entrees: Entree[] = arts.map((x) => ({
    type: "article",
    jour: jourDe(x.data.date),
    genre: x.data.genre,
    titre: x.data.titre,
    texte: x.data.description,
    href: `/actualites/${x.id}`,
  }));
  return [...entrees, ...brs].sort((x, y) => y.jour.localeCompare(x.jour) || Number(y.type === "article") - Number(x.type === "article"));
}

/** « 4 mars 2026 », sans passer par Date (pas de décalage de fuseau). */
export function jourLisible(jour: string): string {
  const [a, m, j] = jour.split("-").map(Number) as [number, number, number];
  return `${j === 1 ? "1er" : j} ${MOIS[m - 1]} ${a}`;
}
