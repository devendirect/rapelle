// Phrase calculée en tête des pages marque, enseigne, catégorie et risque : ce que la
// page a de propre, en chiffres datés qui se citent tels quels (« Marque X : 14 rappels
// depuis 2021, dont 2 en cours. Le plus récent… »). Elle sert aussi de description.
import { accentuer, dictionnaireAccents } from "./accents.ts";
import { lignes } from "./db.ts";
import { couper, dateLongue, libelleProduit, nombre, nomSousCategorie, pourcent, titreCourt } from "./format.ts";

export type Entite = "marque" | "enseigne" | "categorie" | "risque";

/** Fiches de l'entité ; $1 est son slug. */
const CONDITION: Record<Entite, string> = {
  marque: `f.marque_id = (SELECT id FROM marque WHERE slug = $1)`,
  enseigne: `EXISTS (SELECT 1 FROM fiche_enseigne fe JOIN enseigne e ON e.id = fe.enseigne_id WHERE fe.fiche_id = f.id AND e.slug = $1 AND e.type = 'enseigne')`,
  categorie: `f.categorie_id = (SELECT id FROM categorie WHERE slug = $1)`,
  risque: `EXISTS (SELECT 1 FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id WHERE fr.fiche_id = f.id AND r.slug = $1)`,
};

/** Rubriques fourre-tout : jamais citées comme « le plus fréquent ». */
const FOURRE_TOUT = `'autre-risque', 'autres', 'autres-moyens-de-deplacement'`;

interface Compte {
  slug: string;
  nom: string;
  n: number;
}

export interface Resume {
  total: number;
  enCours: number;
  /** Année du premier rappel. */
  depuis: string | null;
  /** Rappels des 12 derniers mois, et des 12 mois d'avant. */
  n12: number;
  nPrec12: number;
  /** Fenêtre des classements : 12 mois, ou tout l'historique (marques, risques rares). */
  fenetre: "12m" | "tout";
  nFenetre: number;
  alimFenetre: number;
  /** Tous les rappels des 12 derniers mois, toutes entités confondues. */
  tous12: number;
  risque: Compte | null;
  produit: Compte | null;
  dernier: { numero: string; libelle: string; date: string; risque: string | null } | null;
  /** Rang de l'enseigne parmi les enseignes les plus citées en 12 mois. */
  rang: number | null;
}

export async function resume(entite: Entite, slug: string, fenetre: "12m" | "tout"): Promise<Resume | null> {
  const [r] = await lignes<Omit<Resume, "fenetre" | "rang">>(
    `WITH x AS (
       SELECT f.id, f.statut, f.date_publication AS d, f.sous_categorie_id, f.categorie_id, f.numero_fiche, f.libelle
       FROM fiche f WHERE f.presente_dans_source AND ${CONDITION[entite]}),
     w AS (SELECT * FROM x WHERE $2 = 'tout' OR d >= now() - interval '12 months')
     SELECT
       (SELECT count(*) FROM x)::int AS total,
       (SELECT count(*) FROM x WHERE statut = 'en_cours')::int AS "enCours",
       (SELECT to_char(min(d) AT TIME ZONE 'Europe/Paris', 'YYYY') FROM x) AS depuis,
       (SELECT count(*) FROM x WHERE d >= now() - interval '12 months')::int AS n12,
       (SELECT count(*) FROM x WHERE d >= now() - interval '24 months' AND d < now() - interval '12 months')::int AS "nPrec12",
       (SELECT count(*) FROM w)::int AS "nFenetre",
       (SELECT count(*) FROM w JOIN categorie c ON c.id = w.categorie_id WHERE c.slug = 'alimentation')::int AS "alimFenetre",
       (SELECT count(*) FROM fiche WHERE presente_dans_source AND date_publication >= now() - interval '12 months')::int AS tous12,
       (SELECT json_build_object('slug', r.slug, 'nom', r.libelle, 'n', count(*))
        FROM w JOIN fiche_risque fr ON fr.fiche_id = w.id JOIN risque r ON r.id = fr.risque_id
        WHERE r.slug NOT IN (${FOURRE_TOUT}) AND r.slug <> $1
        GROUP BY r.id ORDER BY count(*) DESC, r.slug LIMIT 1) AS risque,
       (SELECT json_build_object('slug', sc.slug, 'nom', sc.nom, 'n', count(*))
        FROM w JOIN sous_categorie sc ON sc.id = w.sous_categorie_id
        WHERE sc.slug NOT IN (${FOURRE_TOUT})
        GROUP BY sc.id ORDER BY count(*) DESC, sc.slug LIMIT 1) AS produit,
       (SELECT json_build_object('numero', x.numero_fiche, 'libelle', x.libelle, 'date', x.d,
                                 'risque', (SELECT r.libelle FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id
                                            WHERE fr.fiche_id = x.id AND r.slug NOT IN (${FOURRE_TOUT}) ORDER BY r.id LIMIT 1))
        FROM x ORDER BY x.d DESC LIMIT 1) AS dernier`,
    [slug, fenetre],
  );
  if (!r || r.total === 0) return null;
  // La source écrit souvent sans accents (« equipements », « creme fraiche ») : on les rétablit.
  const dico = await dictionnaireAccents();
  if (r.dernier) r.dernier.libelle = accentuer(r.dernier.libelle, dico);
  if (r.produit) r.produit.nom = accentuer(r.produit.nom, dico);
  let rang: number | null = null;
  if (entite === "enseigne" && r.n12 > 0) {
    const [x] = await lignes<{ rang: number }>(
      `SELECT (count(*) + 1)::int AS rang FROM (
         SELECT fe.enseigne_id FROM fiche_enseigne fe JOIN enseigne e ON e.id = fe.enseigne_id AND e.type = 'enseigne'
         JOIN fiche f ON f.id = fe.fiche_id AND f.presente_dans_source AND f.date_publication >= now() - interval '12 months'
         GROUP BY 1 HAVING count(*) > $1) t`,
      [r.n12],
    );
    rang = x?.rang ?? null;
  }
  return { ...r, fenetre, rang };
}

// ------------------------------------------------------------ phrases

const pluriel = (n: number, un: string, plusieurs: string) => `${nombre(n)} ${n > 1 ? plusieurs : un}`;
const pc = (n: number, total: number) => pourcent((n * 100) / Math.max(1, total));

/** « (+12 % par rapport aux 12 mois précédents) », ou rien si l'écart n'a pas de sens. */
function ecart12(r: Resume): string {
  if (r.nPrec12 < 5) return "";
  const e = ((r.n12 - r.nPrec12) * 100) / r.nPrec12;
  if (Math.abs(e) < 5) return ", un niveau stable par rapport aux 12 mois précédents";
  return `, ${e > 0 ? "en hausse" : "en baisse"} de ${Math.round(Math.abs(e))} % par rapport aux 12 mois précédents (${nombre(r.nPrec12)})`;
}

function phraseDernier(r: Resume, avecRisque = true): string {
  if (!r.dernier) return "";
  const risque = avecRisque && r.dernier.risque ? ` (${r.dernier.risque})` : "";
  return ` Le plus récent, publié le ${dateLongue(r.dernier.date)}, concerne « ${couper(titreCourt(libelleProduit(r.dernier.libelle)), 90)} »${risque}.`;
}

function phraseRisque(r: Resume, base: number): string {
  if (!r.risque || base < 3 || r.risque.n < 2) return "";
  const part = r.risque.n === base ? "tous ces rappels" : `${pc(r.risque.n, base)} de ces rappels`;
  return ` Risque le plus fréquent : ${r.risque.nom} (${part}).`;
}

function phraseProduit(r: Resume, base: number, libelle = "Produits les plus concernés"): string {
  // Un seul type de produit pour toute la page (« sports et loisirs ») : rien à apprendre.
  if (!r.produit || base < 3 || r.produit.n < 2 || r.produit.n === base) return "";
  return ` ${libelle} : ${nomSousCategorie(r.produit.nom).toLowerCase()} (${nombre(r.produit.n)}).`;
}

/** La phrase de tête d'une page, à partir de son résumé. */
export function phrase(entite: Entite, nom: string, r: Resume): string {
  const enCours = r.enCours > 0 ? `, dont ${nombre(r.enCours)} encore en cours` : ", aucun encore en cours";
  switch (entite) {
    case "marque": {
      // Sans historique plus ancien que 12 mois, la comparaison n'apprend rien.
      const recent = r.total >= 5 && r.total > r.n12 && (r.n12 > 0 || r.nPrec12 > 0)
        ? ` En 12 mois : ${pluriel(r.n12, "rappel", "rappels")}, contre ${r.nPrec12 > 0 ? nombre(r.nPrec12) : "aucun"} les 12 mois d'avant.`
        : "";
      const periode = r.depuis === new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }).slice(0, 4) ? `en ${r.depuis}` : `depuis ${r.depuis}`;
      return `${nom} : ${pluriel(r.total, "rappel", "rappels")} de produits ${periode}${enCours}.${phraseDernier(r)}${phraseRisque(r, r.nFenetre)}${recent}`;
    }
    case "enseigne": {
      if (r.n12 === 0) return `${nom} : aucun rappel ne la cite en 12 mois ; ${pluriel(r.total, "rappel", "rappels")} depuis ${r.depuis}.${phraseDernier(r)}`;
      const rang = r.rang === 1 ? ", ce qui en fait l'enseigne la plus citée" : r.rang && r.rang <= 15 ? `, ce qui en fait la ${r.rang}e enseigne la plus citée` : "";
      return `${nom} figure parmi les distributeurs de ${pluriel(r.n12, "rappel", "rappels")} de produits publiés en 12 mois${rang}${ecart12(r)}.${phraseRisque(r, r.nFenetre)}${phraseProduit(r, r.nFenetre)}${phraseDernier(r)}`;
    }
    case "categorie": {
      if (r.n12 === 0) return `${nom} : aucun rappel en 12 mois ; ${pluriel(r.total, "rappel", "rappels")} depuis ${r.depuis}.${phraseDernier(r)}`;
      return `${nom} : ${pluriel(r.n12, "rappel", "rappels")} en 12 mois, soit ${pc(r.n12, r.tous12)} de tous les rappels de produits${ecart12(r)}.${phraseRisque(r, r.nFenetre)}${phraseProduit(r, r.nFenetre, "Type de produit le plus rappelé")}${phraseDernier(r)}`;
    }
    case "risque": {
      if (r.n12 === 0) return `${nom} : aucun rappel en 12 mois ; ${pluriel(r.total, "rappel", "rappels")} de produits depuis ${r.depuis}.${phraseProduit(r, r.nFenetre)}${phraseDernier(r, false)}`;
      const alim = r.alimFenetre === r.nFenetre ? ", tous en alimentation" : r.alimFenetre > 0 ? `, dont ${pc(r.alimFenetre, r.nFenetre)} en alimentation` : "";
      return `${nom} : ${pluriel(r.n12, "rappel", "rappels")} de produits en 12 mois${alim}${ecart12(r)}.${phraseProduit(r, r.nFenetre)}${phraseDernier(r, false)}`;
    }
  }
}

/** Description pour les moteurs : la phrase, coupée proprement vers 300 caractères. */
export function description(texte: string, max = 300): string {
  if (texte.length <= max) return texte;
  const coupe = texte.slice(0, max);
  const fin = coupe.lastIndexOf(". ");
  return fin > 80 ? coupe.slice(0, fin + 1) : `${coupe.replace(/\s+\S*$/, "")}…`;
}
