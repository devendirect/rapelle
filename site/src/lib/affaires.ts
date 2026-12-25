// Affaires : les fiches d'un même incident, regroupées. Un incident sanitaire
// (Listeria dans un atelier, défaut d'étanchéité d'une ligne de conserves) donne
// souvent des dizaines de fiches, une par produit ou par marque, publiées en
// quelques jours ou quelques semaines. RappelConso les publie séparément ; ici
// elles forment une page.
//
// Règle : fiches qui citent le même établissement agréé (marque de salubrité),
// chacune publiée moins de ÉCART_MAX jours après la précédente. Une affaire a au
// moins TAILLE_MIN fiches. Une fiche qui cite plusieurs établissements peut
// former deux groupes presque identiques : on garde le plus grand, et on écarte
// tout groupe dont la moitié des fiches est déjà dans une affaire retenue.
import { lignes } from "./db.ts";
import { nomEtablissement, numeroAgrement, urlEtablissement } from "./format.ts";

export const TAILLE_MIN = 5;
const ECART_MAX_JOURS = 30;
const DUREE_CACHE = 60 * 60 * 1000;
/** Une affaire dont la dernière fiche a moins de 30 jours est « en cours ». */
const JOURS_ACTIVE = 30;

export interface Affaire {
  slug: string;
  agrement: string;
  nom: string | null;
  commune: string | null;
  departement: string;
  /** Numéros des fiches, de la plus ancienne à la plus récente. */
  numeros: string[];
  n: number;
  enCours: number;
  /** Première et dernière publication, « AAAA-MM-JJ » (heure de Paris). */
  debut: string;
  fin: string;
  /** Risque le plus cité par les fiches, hors rubriques fourre-tout. */
  risque: { slug: string; nom: string } | null;
  /** Dernière fiche publiée il y a moins de 30 jours. */
  active: boolean;
}

interface LigneAgrement {
  numero: string;
  agrement: string;
  jour: string;
  statut: string;
  risques: { s: string; n: string }[];
}

const FOURRE_TOUT = new Set(["autre-risque"]);

const slugifier = (texte: string) =>
  texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50)
    .replace(/-$/, "");

let cache: { le: number; affaires: Affaire[] } | null = null;

/** Toutes les affaires, la plus récente d'abord. Calculées une fois par heure. */
export async function affaires(): Promise<Affaire[]> {
  if (cache && Date.now() - cache.le < DUREE_CACHE) return cache.affaires;
  const fiches = await lignes<LigneAgrement>(
    `SELECT f.numero_fiche AS numero, a AS agrement, to_char(f.date_publication AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS jour,
            f.statut,
            coalesce((SELECT json_agg(json_build_object('s', r.slug, 'n', r.libelle)) FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id
                      WHERE fr.fiche_id = f.id), '[]') AS risques
     FROM fiche f, unnest(f.agrements) a
     WHERE f.presente_dans_source
     ORDER BY a, f.date_publication, f.numero_fiche`,
  );

  // Groupes par établissement, coupés quand deux fiches sont trop éloignées.
  const groupes: LigneAgrement[][] = [];
  let courant: LigneAgrement[] = [];
  const jours = (a: string, b: string) => (Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000;
  for (const f of fiches) {
    const precedente = courant.at(-1);
    if (precedente && (precedente.agrement !== f.agrement || jours(precedente.jour, f.jour) > ECART_MAX_JOURS)) {
      groupes.push(courant);
      courant = [];
    }
    // Une fiche qui cite deux fois le même établissement ne compte qu'une fois.
    if (!courant.some((x) => x.numero === f.numero)) courant.push(f);
  }
  if (courant.length) groupes.push(courant);

  // Les plus grands d'abord ; un groupe déjà couvert à moitié par une affaire retenue est écarté.
  const retenus: LigneAgrement[][] = [];
  const dejaPris = new Set<string>();
  for (const g of groupes.filter((g) => g.length >= TAILLE_MIN).sort((a, b) => b.length - a.length)) {
    const communs = g.filter((f) => dejaPris.has(f.numero)).length;
    if (communs * 2 >= g.length) continue;
    retenus.push(g);
    for (const f of g) dejaPris.add(f.numero);
  }

  const agrements = [...new Set(retenus.map((g) => g[0]!.agrement))];
  const etablissements = await lignes<{ agrement: string; nom: string | null; commune: string | null; departement: string }>(
    `SELECT a AS agrement, e.nom, coalesce(e.commune_nom, c.nom) AS commune,
            coalesce(c.departement_code, CASE WHEN a LIKE '97%' THEN left(a, 3) ELSE left(a, 2) END) AS departement
     FROM unnest($1::text[]) a LEFT JOIN etablissement e ON e.agrement = a LEFT JOIN commune c ON c.code = left(a, 5)`,
    [agrements],
  );
  const parAgrement = new Map(etablissements.map((e) => [e.agrement, e]));
  const aujourdhui = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });

  const liste = retenus.map((g): Affaire => {
    const premier = g[0]!;
    const e = parAgrement.get(premier.agrement);
    const debut = premier.jour;
    const fin = g.at(-1)!.jour;
    const compte = new Map<string, { nom: string; n: number }>();
    for (const f of g) {
      for (const r of f.risques) {
        if (FOURRE_TOUT.has(r.s)) continue;
        const v = compte.get(r.s) ?? { nom: r.n, n: 0 };
        v.n++;
        compte.set(r.s, v);
      }
    }
    const [risqueSlug, risque] = [...compte].sort((a, b) => b[1].n - a[1].n)[0] ?? [];
    const segment = urlEtablissement(premier.agrement).split("/").pop()!;
    const nom = e?.nom ? slugifier(nomEtablissement(e.nom)) : "";
    return {
      slug: [debut.slice(0, 7), nom, segment].filter(Boolean).join("-"),
      agrement: premier.agrement,
      nom: e?.nom ?? null,
      commune: e?.commune ?? null,
      departement: e?.departement ?? premier.agrement.slice(0, 2),
      numeros: g.map((f) => f.numero),
      n: g.length,
      enCours: g.filter((f) => f.statut === "en_cours").length,
      debut,
      fin,
      risque: risqueSlug && risque ? { slug: risqueSlug, nom: risque.nom } : null,
      active: jours(fin, aujourdhui) < JOURS_ACTIVE,
    };
  });
  liste.sort((a, b) => b.fin.localeCompare(a.fin) || b.n - a.n);
  cache = { le: Date.now(), affaires: liste };
  return liste;
}

export async function affaire(slug: string): Promise<Affaire | null> {
  return (await affaires()).find((a) => a.slug === slug) ?? null;
}

/** L'affaire dont fait partie une fiche, s'il y en a une. */
export async function affaireDeFiche(numero: string): Promise<Affaire | null> {
  return (await affaires()).find((a) => a.numeros.includes(numero)) ?? null;
}

/** Les affaires d'un établissement, la plus récente d'abord. */
export async function affairesDEtablissement(agrement: string): Promise<Affaire[]> {
  return (await affaires()).filter((a) => a.agrement === agrement);
}

/** Nom lisible de l'établissement d'une affaire. */
export const nomAffaire = (a: Pick<Affaire, "nom" | "commune" | "agrement">): string =>
  a.nom ? nomEtablissement(a.nom) : a.commune ? `Établissement ${de(a.commune)}${a.commune}` : `Établissement ${numeroAgrement(a.agrement)}`;

/** « de » ou « d' » devant un nom de lieu. */
export const de = (mot: string): string => (/^[aeiouyhâéèêîôû]/i.test(mot) ? "d'" : "de ");

/** Nom de risque dans une phrase : les noms de bactéries gardent leur majuscule (« Listeria »), pas les noms communs (« salmonelle », « défaut de fabrication »). */
export const risqueDansPhrase = (nom: string): string =>
  /^(Listeria|E\. coli|Bacillus|Campylobacter|Clostridium|Pseudomonas|Vibrio)/.test(nom) ? nom : nom.charAt(0).toLowerCase() + nom.slice(1);

/** Le même nom, au milieu d'une phrase : « liées à un établissement de Vienne ». */
export const nomAffaireDansPhrase = (a: Pick<Affaire, "nom" | "commune" | "agrement">): string =>
  a.nom ? nomEtablissement(a.nom) : a.commune ? `un établissement ${de(a.commune)}${a.commune}` : `l'établissement ${numeroAgrement(a.agrement)}`;
