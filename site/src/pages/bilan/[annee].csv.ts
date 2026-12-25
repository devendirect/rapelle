// Données du bilan d'une année : une ligne par fiche, avec ce que Rappelle ajoute à la
// source (marque et enseignes reconnues, établissements, zone de vente). Point-virgule et
// BOM UTF-8 : le fichier s'ouvre tel quel dans un tableur réglé en français.
import type { APIRoute } from "astro";
import { anneesDisponibles, fichesCsv } from "../../lib/bilan.ts";
import { urlFiche } from "../../lib/format.ts";

const COLONNES = [
  "numero_fiche",
  "date_publication",
  "statut",
  "categorie",
  "sous_categorie",
  "libelle",
  "marque",
  "marque_texte_source",
  "risques",
  "enseignes",
  "agrements_sanitaires",
  "zone_vente",
  "departements",
  "modifiee_apres_publication",
  "url_rappelle",
  "url_rappelconso",
];

/** Champ CSV : entre guillemets s'il contient un séparateur, un guillemet ou un saut de ligne. */
const champ = (v: unknown): string => {
  const s = v === null || v === undefined ? "" : String(v).replace(/\r?\n/g, " ");
  return /[;"]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export const GET: APIRoute = async ({ params, site }) => {
  const annee = Number(params.annee);
  if (!/^\d{4}$/.test(params.annee ?? "") || !anneesDisponibles().includes(annee)) return new Response(null, { status: 404 });
  const base = site ?? new URL("https://rappelle.fr");
  const fiches = await fichesCsv(annee);
  const corps = fiches.map((f) =>
    [
      f.numero,
      f.date,
      f.statut,
      f.categorie,
      f.sousCategorie,
      f.libelle,
      f.marque,
      f.marqueTexte,
      f.risques,
      f.enseignes,
      f.agrements,
      f.portee,
      f.departements,
      f.modifiee ? "oui" : "non",
      new URL(urlFiche(f.numero), base).href,
      f.lienFicheRappel,
    ]
      .map(champ)
      .join(";"),
  );
  return new Response(`\uFEFF${[COLONNES.join(";"), ...corps].join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rappels-produits-${annee}-rappelle.csv"`,
      "Cache-Control": "public, max-age=3600",
      "X-Robots-Tag": "noindex",
    },
  });
};
