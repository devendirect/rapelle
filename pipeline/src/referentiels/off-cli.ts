// Charge les produits Open Food Facts correspondant aux codes-barres de nos
// rappels, depuis l'export complet téléchargé à la main :
//   npm run off -- <chemin vers openfoodfacts-products.jsonl.gz>
// Le fichier (plusieurs Go) est lu en flux, ligne par ligne, sans être
// décompressé sur le disque. Seuls nos codes-barres sont gardés.
import { createReadStream, existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { chargerFichierEnv, loadEnv } from "../config/env.ts";
import { creerPool } from "../db/client.ts";
import { codeDeLaLigne, lireProduit, type ProduitOff } from "./open-food-facts.ts";

const COLONNES = [
  "gtin", "nom", "nom_generique", "marque", "quantite", "image", "categories", "allergenes", "traces", "ingredients",
  "codes_emballeur", "maj_source",
];

async function main(): Promise<void> {
  const chemin = process.argv[2];
  if (!chemin || !existsSync(chemin)) throw new Error("Usage : npm run off -- <chemin vers openfoodfacts-products.jsonl.gz>");
  chargerFichierEnv();
  const pool = creerPool(loadEnv());
  try {
    const { rows } = await pool.query<{ gtin: string }>(
      `SELECT DISTINCT gtin_14 AS gtin FROM produit_rappele WHERE gtin_valide AND NOT gtin_magasin AND gtin_14 !~ '^0+$'`,
    );
    const nosCodes = new Set(rows.map((r) => r.gtin));
    console.log(`[off] ${nosCodes.size} codes-barres à chercher dans ${chemin}`);

    const flux = createReadStream(chemin).pipe(chemin.endsWith(".gz") ? createGunzip() : new (await import("node:stream")).PassThrough());
    const lignes = createInterface({ input: flux, crlfDelay: Infinity });
    const trouves = new Map<string, ProduitOff>();
    let lues = 0;
    const debut = Date.now();
    for await (const ligne of lignes) {
      lues++;
      if (lues % 500_000 === 0) console.log(`[off] ${lues.toLocaleString("fr-FR")} lignes lues, ${trouves.size} produits trouvés`);
      const code = codeDeLaLigne(ligne);
      if (!code || !nosCodes.has(code)) continue;
      try {
        const p = lireProduit(JSON.parse(ligne) as Record<string, unknown>);
        if (p) trouves.set(p.gtin, p);
      } catch {
        // Ligne mal formée : on passe.
      }
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM produit_off");
      const valeurs = [...trouves.values()];
      for (let i = 0; i < valeurs.length; i += 300) {
        const paquet = valeurs.slice(i, i + 300);
        const params: unknown[] = [];
        const tuples = paquet.map((p) => {
          const v = [p.gtin, p.nom, p.nomGenerique, p.marque, p.quantite, p.image, p.categories, p.allergenes, p.traces, p.ingredients, p.codesEmballeur, p.majSource];
          const debutParam = params.length;
          params.push(...v);
          return `(${v.map((_, k) => `$${debutParam + k + 1}`).join(", ")})`;
        });
        await client.query(`INSERT INTO produit_off (${COLONNES.join(", ")}) VALUES ${tuples.join(", ")}`, params);
      }
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
    const duree = Math.round((Date.now() - debut) / 1000);
    console.log(
      `[off] ${lues.toLocaleString("fr-FR")} lignes lues en ${duree} s : ${trouves.size} produits sur ${nosCodes.size} codes-barres (${Math.round((trouves.size * 100) / Math.max(1, nosCodes.size))} %)`,
    );
  } finally {
    await pool.end();
  }
}

main()
  .then(() => process.exit(0))
  .catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
