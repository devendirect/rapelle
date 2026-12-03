import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { enseigne, enseigneAlias, marqueAlias, risqueAlias, triage, zoneAlias } from "../db/schema/index.ts";

export type TypeAxe = "marque" | "enseigne" | "risque" | "zone";

export function normaliserValeur(valeur: string): string {
  return valeur.trim().toLowerCase().replace(/\s+/g, " ");
}

// Motifs de rattachement par inclusion, appliqués aux enseignes uniquement et
// seulement après échec de l'alias exact. Mesuré sur le fichier réel : 77,4 %
// des valeurs distributeur distinctes n'apparaissent qu'une fois, parce que le
// champ contient des points de vente ("e.leclerc dieppe", "magasin cora à
// dorlisheim") et non des enseignes. L'alias exact plafonne à ~56 % même avec
// 1 000 entrées ; l'inclusion capture cette traîne.
//
// Liste volontairement conservatrice : sont exclus les noms trop courts ou
// ambigus qui produiraient des faux positifs (ex. "match", "fresh", "u").
// Chaque motif pointe vers un slug d'enseigne, résolu au chargement.
const MOTIFS_INCLUSION_ENSEIGNE: ReadonlyArray<readonly [motif: string, slugEnseigne: string]> = [
  ["leclerc", "leclerc"],
  ["intermarche", "intermarche"],
  ["intermarché", "intermarche"],
  ["carrefour", "carrefour"],
  ["auchan", "auchan"],
  ["casino", "casino"],
  ["monoprix", "monoprix"],
  ["franprix", "franprix"],
  ["biocoop", "biocoop"],
  ["picard", "picard"],
  ["lidl", "lidl"],
  ["aldi", "aldi"],
  ["netto", "netto"],
  ["cora", "cora"],
  ["grand frais", "grand-frais"],
  ["super u", "systeme-u"],
  ["systeme u", "systeme-u"],
  ["système u", "systeme-u"],
  ["magasins u", "systeme-u"],
  ["hyper u", "systeme-u"],
  ["u express", "systeme-u"],
  ["naturalia", "naturalia"],
  ["amazon", "amazon"],
  ["promocash", "promocash"],
  ["leader price", "leader-price"],
  ["decathlon", "decathlon"],
  ["gamm vert", "gamm-vert"],
  ["joueclub", "joueclub"],
  ["stokomani", "stokomani"],
  ["temu", "temu"],
];

// À incrémenter à chaque changement des règles de dérivation (analyseurs,
// normalisations) : toutes les fiches seront redérivées au run suivant.
export const VERSION_REGLES_DERIVATION = 10;

export interface MoteurAlias {
  /** Version des règles + empreinte des alias : cf. fiche.empreinte_derivation. */
  empreinte: string;
  marques: Map<string, number>;
  enseignes: Map<string, number>;
  risques: Map<string, number>;
  /** Fragments de zone curés → départements (cf. parsing/zone-vente). */
  zones: Map<string, string[]>;
  /** Motifs d'inclusion résolus vers un identifiant d'enseigne existant. */
  motifsEnseigne: ReadonlyArray<readonly [string, number]>;
  /** Valeurs non résolues, accumulées puis écrites en une fois (cf. viderFileTriage). */
  fileTriage: Map<string, number>;
}

// Les tables d'alias sont petites par construction (elles ne grossissent que
// par curation manuelle), donc entièrement chargeables en mémoire. Cela
// supprime ~90 000 requêtes par run complet.
export async function chargerMoteurAlias(db: Db): Promise<MoteurAlias> {
  const [marques, enseignes, risques, enseignesConnues, zones] = await Promise.all([
    db.select().from(marqueAlias),
    db.select().from(enseigneAlias),
    db.select().from(risqueAlias),
    db.select({ id: enseigne.id, slug: enseigne.slug }).from(enseigne),
    db.select().from(zoneAlias),
  ]);

  const parFragment = new Map<string, string[]>();
  for (const z of zones) {
    const codes = parFragment.get(z.valeurBrute) ?? [];
    codes.push(z.departementCode);
    parFragment.set(z.valeurBrute, codes);
  }

  const parSlug = new Map(enseignesConnues.map((e) => [e.slug, e.id]));
  const motifsEnseigne: Array<readonly [string, number]> = [];
  for (const [motif, slug] of MOTIFS_INCLUSION_ENSEIGNE) {
    const id = parSlug.get(slug);
    // Un motif dont l'enseigne n'a pas été seedée est simplement ignoré.
    if (id !== undefined) motifsEnseigne.push([motif, id]);
  }

  // Empreinte déterministe du contenu des alias : un alias ajouté, modifié ou
  // retiré change l'empreinte, donc déclenche la redérivation des fiches.
  const hash = createHash("sha256");
  const sections: ReadonlyArray<readonly [string, string[]]> = [
    ["marque", marques.map((a) => `${a.valeurBrute}\t${a.marqueId}`)],
    ["enseigne", enseignes.map((a) => `${a.valeurBrute}\t${a.enseigneId}`)],
    ["risque", risques.map((a) => `${a.valeurBrute}\t${a.risqueId}`)],
    ["zone", zones.map((a) => `${a.valeurBrute}\t${a.departementCode}`)],
    ["motif", motifsEnseigne.map(([m, id]) => `${m}\t${id}`)],
  ];
  for (const [nom, lignes] of sections) {
    hash.update(`${nom}\n${[...lignes].sort().join("\n")}\n`);
  }
  const empreinte = `v${VERSION_REGLES_DERIVATION}-${hash.digest("hex").slice(0, 16)}`;

  return {
    empreinte,
    marques: new Map(marques.map((a) => [a.valeurBrute, a.marqueId])),
    enseignes: new Map(enseignes.map((a) => [a.valeurBrute, a.enseigneId])),
    risques: new Map(risques.map((a) => [a.valeurBrute, a.risqueId])),
    zones: parFragment,
    motifsEnseigne,
    fileTriage: new Map(),
  };
}

// Piège n°5 — règle critique : une valeur brute inconnue ne crée jamais
// d'entité automatiquement. Elle est comptabilisée pour résolution manuelle.
export function noterTriage(moteur: MoteurAlias, typeAxe: TypeAxe, valeurBrute: string): void {
  const cle = `${typeAxe}\n${valeurBrute}`;
  moteur.fileTriage.set(cle, (moteur.fileTriage.get(cle) ?? 0) + 1);
}

const TAILLE_LOT_TRIAGE = 500;

// Écrit la file accumulée en une passe groupée, plutôt qu'un upsert par
// occurrence pendant la boucle d'ingestion (~20 000 au premier run).
/**
 * @param recensementComplet vrai quand ce run a traité toutes les fiches de la
 *   source (premier run, ou redérivation générale) : les compteurs sont alors
 *   remplacés par le décompte exact, au lieu d'être cumulés — sinon chaque
 *   redérivation générale doublait les occurrences.
 */
export async function viderFileTriage(db: Db, moteur: MoteurAlias, recensementComplet = false): Promise<void> {
  if (recensementComplet) await db.delete(triage);

  const entrees = [...moteur.fileTriage.entries()].map(([cle, nb]) => {
    const separateur = cle.indexOf("\n");
    return {
      typeAxe: cle.slice(0, separateur) as TypeAxe,
      valeurBrute: cle.slice(separateur + 1),
      nbOccurrences: nb,
    };
  });

  for (let i = 0; i < entrees.length; i += TAILLE_LOT_TRIAGE) {
    await db
      .insert(triage)
      .values(entrees.slice(i, i + TAILLE_LOT_TRIAGE))
      .onConflictDoUpdate({
        target: [triage.valeurBrute, triage.typeAxe],
        set: {
          // `excluded` porte la valeur qu'on a tenté d'insérer : on cumule
          // les occurrences de ce run avec celles déjà enregistrées.
          nbOccurrences: sql`${triage.nbOccurrences} + excluded.nb_occurrences`,
          vuA: sql`now()`,
        },
      });
  }

  moteur.fileTriage.clear();
}
