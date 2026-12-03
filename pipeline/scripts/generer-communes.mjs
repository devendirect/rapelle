// Génère src/referentiel/communes-uniques.json à partir de la liste officielle
// des communes (API Géo, https://geo.api.gouv.fr/communes?fields=nom,codeDepartement&format=json).
// Seuls les noms portés par un seul département sont conservés : une commune
// homonyme n'est jamais devinée.
// Usage : node scripts/generer-communes.mjs <communes.json>
import { readFileSync, writeFileSync } from "node:fs";

const normaliser = (v) =>
  v.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[-'’_.]/g, " ").replace(/\s+/g, " ").trim();

const communes = JSON.parse(readFileSync(process.argv[2], "utf8"));
const parNom = new Map();
for (const c of communes) {
  const cle = normaliser(c.nom);
  if (!parNom.has(cle)) parNom.set(cle, new Set());
  parNom.get(cle).add(c.codeDepartement);
}
const uniques = {};
for (const [nom, deps] of [...parNom.entries()].sort()) if (deps.size === 1) uniques[nom] = [...deps][0];
writeFileSync(new URL("../src/referentiel/communes-uniques.json", import.meta.url), JSON.stringify(uniques));
console.log(`${communes.length} communes, ${parNom.size} noms, ${Object.keys(uniques).length} noms uniques`);
