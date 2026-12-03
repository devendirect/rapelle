// Propose des lignes à ajouter à src/seed/marques.tsv : les marques en attente
// de triage citées par au moins N fiches, regroupées par clé, avec un nom
// affichable et, quand le nom contient celui d'une enseigne, l'enseigne dont
// ce serait la marque de distributeur. Rien n'est écrit en base : la liste est
// relue à la main avant d'être ajoutée au fichier (piège n°5).
//
//   npm run marques:proposer -- 5 > propositions.tsv
import { sql } from "drizzle-orm";
import { cleMarque } from "../alias/marque.ts";
import { chargerFichierEnv, loadEnv } from "../config/env.ts";
import { creerDb, creerPool } from "../db/client.ts";
import { slugifier } from "../ingest/slug.ts";
import { nomAffichable } from "./nom-affichable.ts";

async function main(): Promise<void> {
  chargerFichierEnv();
  const env = loadEnv();
  const pool = creerPool(env);
  const db = creerDb(pool);
  const minimum = Number(process.argv[2] ?? 5);

  try {
    const enAttente = await db.execute<{ cle: string; n: number }>(
      sql`SELECT valeur_brute AS cle, nb_occurrences::int AS n FROM triage WHERE type_axe = 'marque' AND nb_occurrences >= ${minimum} ORDER BY nb_occurrences DESC`,
    );
    // Écritures brutes telles que publiées, pour retrouver accents et forme usuelle.
    const brutes = await db.execute<{ brut: string; n: number }>(
      sql`SELECT payload->>'marque_produit' AS brut, count(*)::int AS n
          FROM fiche f JOIN LATERAL (SELECT payload FROM fiche_snapshot s WHERE s.fiche_id = f.id ORDER BY s.id DESC LIMIT 1) d ON true
          WHERE payload->>'marque_produit' IS NOT NULL GROUP BY 1`,
    );
    const enseignes = await db.execute<{ cle: string; slug: string }>(
      sql`SELECT a.valeur_brute AS cle, e.slug FROM enseigne_alias a JOIN enseigne e ON e.id = a.enseigne_id WHERE e.type = 'enseigne'`,
    );

    const meilleureEcriture = new Map<string, { brut: string; n: number }>();
    for (const { brut, n } of brutes.rows) {
      const cle = cleMarque(brut);
      const actuelle = meilleureEcriture.get(cle);
      // À fréquence égale, on préfère l'écriture accentuée.
      if (!actuelle || n > actuelle.n || (n === actuelle.n && brut.normalize("NFD").length > actuelle.brut.normalize("NFD").length)) {
        meilleureEcriture.set(cle, { brut, n });
      }
    }
    const prefixesEnseigne = enseignes.rows
      .map((e) => ({ cle: cleMarque(e.cle), slug: e.slug }))
      .filter((e) => e.cle.length >= 2)
      .sort((a, b) => b.cle.length - a.cle.length);

    console.log("# cle\tnom\tslug\tenseigne_si_marque_de_distributeur\t(fiches)");
    for (const { cle, n } of enAttente.rows) {
      const nom = nomAffichable(meilleureEcriture.get(cle)?.brut ?? cle);
      const mdd = prefixesEnseigne.find((e) => cle === e.cle || cle.startsWith(`${e.cle} `));
      console.log(`${cle}\t${nom}\t${slugifier(nom)}\t${mdd?.slug ?? ""}\t# ${n}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((erreur: unknown) => {
  console.error("[marques:proposer] échec :", erreur);
  process.exit(1);
});
