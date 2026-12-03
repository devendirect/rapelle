// Recharge les référentiels publics utilisés par le site :
//   - communes (geo.api.gouv.fr) : nom et position de chaque commune, actuelle
//     ou ancienne, pour situer un numéro d'agrément ;
//   - établissements agréés (Alim'confiance, DGAL) : nom et adresse derrière
//     un numéro d'agrément ;
//   - magasins des enseignes suivies (BANCO, d'après OpenStreetMap).
// Communes et établissements sont sous Licence Ouverte, les magasins sous ODbL.
// Seule l'identité des établissements est conservée, jamais les résultats
// d'inspection.
// À lancer une fois par semaine environ (les deux sources bougent peu).
import { gunzipSync } from "node:zlib";
import type { PoolClient } from "pg";
import { chargerFichierEnv, loadEnv } from "../config/env.ts";
import { creerPool } from "../db/client.ts";
import { lireCsv } from "./csv.ts";
import { creerRattacheur, decouperLigne, TYPES_MAGASIN, type EnseigneConnue } from "./magasins.ts";
import { lireZones, URL_ZONES_CONCHYLICOLES } from "./conchyliculture.ts";
import { lireListeRapports, lireRapport, URL_LISTE_RAPPORTS } from "./safety-gate.ts";
import { extraireDuZip } from "./zip.ts";

const URL_COMMUNES =
  "https://geo.api.gouv.fr/communes?fields=nom,code,codeDepartement,centre,codesPostaux,population&format=json&type=commune-actuelle,arrondissement-municipal";
const URL_ANCIENNES = "https://geo.api.gouv.fr/communes_associees_deleguees?fields=nom,code,codeDepartement,centre,chefLieu&format=json";
const URL_BANCO = "https://geodatamine.fr/dump/shop_craft_office_csv.zip";
const URL_ALIMCONFIANCE =
  "https://dgal.opendatasoft.com/explore/dataset/export_alimconfiance/download/?format=csv&timezone=Europe/Paris&use_labels_for_header=true";

interface CommuneApi {
  nom: string;
  code: string;
  codeDepartement: string;
  chefLieu?: string;
  codesPostaux?: string[];
  population?: number;
  centre?: { coordinates: [number, number] };
}

async function telecharger(url: string): Promise<Buffer> {
  const r = await fetch(url, { headers: { "User-Agent": "Rappelle (referentiels)" }, signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`);
  const brut = Buffer.from(await r.arrayBuffer());
  // L'export Alim'confiance arrive compressé, sans toujours le dire dans ses en-têtes.
  return brut[0] === 0x1f && brut[1] === 0x8b ? gunzipSync(brut) : brut;
}

/** Insère par paquets de 500 lignes (une requête paramétrée par paquet). */
async function inserer(client: PoolClient, table: string, colonnes: string[], lignes: unknown[][]): Promise<void> {
  for (let i = 0; i < lignes.length; i += 500) {
    const paquet = lignes.slice(i, i + 500);
    const valeurs = paquet.map((_, j) => `(${colonnes.map((_, k) => `$${j * colonnes.length + k + 1}`).join(", ")})`).join(", ");
    await client.query(`INSERT INTO ${table} (${colonnes.join(", ")}) VALUES ${valeurs}`, paquet.flat());
  }
}

// Arrondissements municipaux de Paris, Lyon et Marseille : gardés pour situer une
// position, mais sans population (déjà comptée dans leur commune).
const ARRONDISSEMENT = /^(751(0[1-9]|1\d|20)|6938[1-9]|132(0[1-9]|1[0-6]))$/;

const position = (c: CommuneApi) => [c.centre?.coordinates[0] ?? null, c.centre?.coordinates[1] ?? null];

async function chargerCommunes(client: PoolClient): Promise<number> {
  const actuelles = JSON.parse((await telecharger(URL_COMMUNES)).toString("utf8")) as CommuneApi[];
  const anciennes = JSON.parse((await telecharger(URL_ANCIENNES)).toString("utf8")) as CommuneApi[];
  const parCode = new Map<string, unknown[]>();
  for (const c of actuelles) parCode.set(c.code, [c.code, c.nom, c.codeDepartement, null, c.codesPostaux ?? null, ARRONDISSEMENT.test(c.code) ? null : (c.population ?? null), ...position(c)]);
  // Une ancienne commune ne remplace jamais une commune actuelle de même code.
  for (const c of anciennes) {
    if (!parCode.has(c.code)) parCode.set(c.code, [c.code, c.nom, c.codeDepartement, c.chefLieu ?? null, null, null, ...position(c)]);
  }
  await client.query("DELETE FROM commune");
  await inserer(client, "commune", ["code", "nom", "departement_code", "chef_lieu", "codes_postaux", "population", "longitude", "latitude"], [...parCode.values()]);
  return parCode.size;
}

async function chargerEtablissements(client: PoolClient): Promise<number> {
  const lignes = lireCsv((await telecharger(URL_ALIMCONFIANCE)).toString("utf8"), ";");
  // Un établissement apparaît une fois par inspection : on garde la plus récente.
  const parAgrement = new Map<string, { date: string; ligne: unknown[] }>();
  for (const l of lignes) {
    const agrement = (l.Agrement ?? "").trim().toUpperCase();
    if (!/^(\d{2}|2A|2B)\d{6}$/.test(agrement)) continue;
    const date = l.Date_inspection ?? "";
    const deja = parAgrement.get(agrement);
    if (deja && deja.date >= date) continue;
    const nom = (l.APP_Libelle_etablissement || l.Raison_sociale || l.Libelle_etablissement || "").trim();
    if (!nom) continue;
    const [lat, lon] = (l.geores ?? "").split(",").map((x) => Number.parseFloat(x));
    parAgrement.set(agrement, {
      date,
      ligne: [
        agrement,
        nom,
        /^\d{14}$/.test(l.SIRET ?? "") ? l.SIRET : null,
        (l.Adresse_2_UA || l.Adresse_activite || "").trim() || null,
        /^\d{5}$/.test(l.Code_postal ?? "") ? l.Code_postal : null,
        /^[0-9AB]{5}$/i.test(l.com_code ?? "") ? l.com_code : null,
        (l.Libelle_commune || l.com_name || "").trim() || null,
        (l.APP_Libelle_activite_etablissement || "").trim() || null,
        Number.isFinite(lon) ? lon : null,
        Number.isFinite(lat) ? lat : null,
      ],
    });
  }
  await client.query("DELETE FROM etablissement");
  await inserer(
    client,
    "etablissement",
    ["agrement", "nom", "siret", "adresse", "code_postal", "commune_code", "commune_nom", "activite", "longitude", "latitude"],
    [...parAgrement.values()].map((x) => x.ligne),
  );
  return parAgrement.size;
}

async function chargerMagasins(client: PoolClient): Promise<{ total: number; parEnseigne: Map<string, number> }> {
  const { rows: enseignes } = await client.query<EnseigneConnue>(
    `SELECT e.id, e.slug, e.nom, coalesce(array_agg(a.valeur_brute) FILTER (WHERE a.valeur_brute IS NOT NULL), '{}') AS alias
     FROM enseigne e LEFT JOIN enseigne_alias a ON a.enseigne_id = e.id
     WHERE e.type = 'enseigne' GROUP BY e.id`,
  );
  const rattacher = creerRattacheur(enseignes);
  const slugs = new Map(enseignes.map((e) => [e.id, e.slug]));
  const texte = extraireDuZip(await telecharger(URL_BANCO), "data.csv").toString("utf8");

  const lignes = texte.split("\n");
  const entete = decouperLigne(lignes[0]!.replace(/^﻿/, "").trim());
  const col = (nom: string) => entete.indexOf(nom);
  const [iX, iY, iId, iType, iNom, iMarque, iCommune] = ["X", "Y", "osm_id", "type", "name", "brand", "com_insee"].map(col);
  if ([iX, iY, iId, iType, iNom, iMarque, iCommune].some((i) => i! < 0)) throw new Error(`BANCO : colonnes inattendues (${entete.join(", ")})`);

  const magasins: unknown[][] = [];
  const parEnseigne = new Map<string, number>();
  const vus = new Set<string>();
  for (let n = 1; n < lignes.length; n++) {
    let ligne = lignes[n]!;
    // Un champ entre guillemets peut contenir un retour à la ligne : on recolle.
    while ((ligne.match(/"/g)?.length ?? 0) % 2 === 1 && n + 1 < lignes.length) ligne += `\n${lignes[++n]}`;
    const c = decouperLigne(ligne.replace(/\r$/, ""));
    if (!TYPES_MAGASIN.has(c[iType!] ?? "")) continue;
    const enseigneId = rattacher(c[iMarque!] || c[iNom!] || "");
    if (enseigneId === null) continue;
    const [lon, lat] = [Number.parseFloat(c[iX!]!), Number.parseFloat(c[iY!]!)];
    const id = c[iId!]!;
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || !id || vus.has(id)) continue;
    vus.add(id);
    const commune = /^[0-9AB]{5}$/i.test(c[iCommune!] ?? "") ? c[iCommune!]!.toUpperCase() : null;
    const departement = commune ? (commune.startsWith("97") ? commune.slice(0, 3) : commune.slice(0, 2)) : null;
    magasins.push([id, enseigneId, (c[iNom!] || null)?.slice(0, 255) ?? null, commune, departement, lon, lat]);
    const slug = slugs.get(enseigneId)!;
    parEnseigne.set(slug, (parEnseigne.get(slug) ?? 0) + 1);
  }
  await client.query("DELETE FROM magasin");
  await inserer(client, "magasin", ["osm_id", "enseigne_id", "nom", "commune_code", "departement_code", "longitude", "latitude"], magasins);
  return { total: magasins.length, parEnseigne };
}

async function chargerZonesConchylicoles(client: PoolClient): Promise<number> {
  const zones = lireZones(JSON.parse((await telecharger(URL_ZONES_CONCHYLICOLES)).toString("utf8")));
  await client.query("DELETE FROM zone_conchylicole");
  await inserer(
    client,
    "zone_conchylicole",
    ["code", "nom", "nom_normalise", "departement", "classement_g1", "classement_g2", "classement_g3", "arrete", "arrete_url", "geometrie"],
    zones.map((z) => [z.code, z.nom, z.nomNormalise, z.departement, ...z.classements, z.arrete, z.arreteUrl, z.geometrie ? JSON.stringify(z.geometrie) : null]),
  );
  return zones.length;
}

// Rapports Safety Gate chargés depuis cette année-là (comme les fiches RappelConso).
const SAFETY_GATE_DEPUIS = 2021;
const COLONNES_ALERTE = [
  "numero", "publie_le", "categorie", "produit", "marque", "nom", "modeles", "lots", "codes_barres",
  "risque", "danger", "mesures", "pays_notifiant", "pays_origine", "niveau", "image", "lien",
];

/**
 * Charge les rapports hebdomadaires Safety Gate pas encore lus. Un rapport par
 * transaction : une interruption ne perd que le rapport en cours.
 */
async function chargerSafetyGate(client: PoolClient): Promise<{ rapports: number; alertes: number }> {
  const liste = lireListeRapports((await telecharger(URL_LISTE_RAPPORTS)).toString("utf8")).filter((r) => r.annee >= SAFETY_GATE_DEPUIS);
  const { rows } = await client.query<{ reference: string }>("SELECT reference FROM rapport_safety_gate");
  const deja = new Set(rows.map((r) => r.reference));
  let rapports = 0;
  let alertes = 0;
  for (const r of liste.filter((x) => !deja.has(x.reference))) {
    const lues = lireRapport((await telecharger(r.url)).toString("utf8"));
    await client.query("BEGIN");
    try {
      for (const a of lues) {
        const valeurs = [
          a.numero, a.publieLe, a.categorie, a.produit, a.marque, a.nom, a.modeles, a.lots, a.codesBarres,
          a.risque, a.danger, a.mesures, a.paysNotifiant, a.paysOrigine, a.niveau, a.image, a.lien,
        ];
        await client.query(
          `INSERT INTO alerte_europe (${COLONNES_ALERTE.join(", ")}) VALUES (${valeurs.map((_, i) => `$${i + 1}`).join(", ")})
           ON CONFLICT (numero) DO UPDATE SET ${COLONNES_ALERTE.slice(1).map((c) => `${c} = excluded.${c}`).join(", ")}`,
          valeurs,
        );
      }
      await client.query("INSERT INTO rapport_safety_gate (reference) VALUES ($1) ON CONFLICT DO NOTHING", [r.reference]);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    }
    rapports++;
    alertes += lues.length;
    // Politesse envers le serveur de la Commission.
    await new Promise((ok) => setTimeout(ok, 300));
  }
  return { rapports, alertes };
}

async function main(): Promise<void> {
  chargerFichierEnv();
  const pool = creerPool(loadEnv());
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const communes = await chargerCommunes(client);
    const etablissements = await chargerEtablissements(client);
    const magasins = await chargerMagasins(client);
    const zones = await chargerZonesConchylicoles(client);
    await client.query("COMMIT");
    console.log(
      `[referentiels] ${communes} communes, ${etablissements} établissements agréés, ${magasins.total} magasins, ${zones} zones conchylicoles`,
    );
    console.log(
      `[referentiels] magasins par enseigne : ${[...magasins.parEnseigne].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${n}`).join(", ")}`,
    );
  } catch (e) {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
    throw e;
  }
  try {
    const sg = await chargerSafetyGate(client);
    console.log(`[referentiels] Safety Gate : ${sg.rapports} nouveaux rapports, ${sg.alertes} alertes`);
  } finally {
    client.release();
    await pool.end();
  }
}

main()
  .then(() => process.exit(0))
  .catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
