import { createServer, type Server } from "node:http";
import { gzipSync } from "node:zlib";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { creerDb, type Db } from "../../src/db/client.ts";
import { executerIngestion } from "../../src/ingest/run.ts";
import { DEPARTEMENTS, REGIONS } from "../../src/referentiel/territoires.ts";

// Test d'intégration : nécessite une base PostgreSQL DÉDIÉE, dont le contenu
// est effacé entre chaque cas. Opt-in explicite pour ne jamais toucher une
// base de travail par inadvertance.
//   TEST_DATABASE_URL=postgres://... pnpm test
const URL_TEST = process.env["TEST_DATABASE_URL"];

const TABLES_A_VIDER = [
  "evenement_fiche",
  "fiche_departement",
  "zone_alias",
  "fiche_snapshot",
  "produit_rappele",
  "fiche_enseigne",
  "fiche_risque",
  "triage",
  "marque_alias",
  "enseigne_alias",
  "risque_alias",
  "fiche",
  "marque",
  "enseigne",
  "risque",
  "sous_categorie",
  "categorie",
  "ingestion_run",
].join(", ");

function ficheSource(surcharges: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 1,
    numero_fiche: "2026-01-0001",
    numero_version: 1,
    rappel_guid: "guid-1",
    libelle: "produit test",
    date_publication: "2026-01-01T00:00:00+00:00",
    date_de_fin_de_la_procedure_de_rappel: null,
    date_debut_commercialisation: null,
    date_date_fin_commercialisation: null,
    nature_juridique_rappel: null,
    categorie_produit: "alimentation",
    sous_categorie_produit: "autres produits alimentaires",
    marque_produit: "marque inconnue au bataillon",
    modeles_ou_references: null,
    identification_produits: ["3701002416628", "l001", "date limite de consommation", "2026-03-01"],
    conditionnements: null,
    temperature_conservation: null,
    marque_salubrite: null,
    informations_complementaires: null,
    zone_geographique_de_vente: null,
    distributeurs: "carrefour",
    motif_rappel: "motif initial",
    risques_encourus: "blessures",
    preconisations_sanitaires: null,
    description_complementaire_risque: null,
    conduites_a_tenir_par_le_consommateur: null,
    numero_contact: null,
    modalites_de_compensation: null,
    informations_complementaires_publiques: null,
    liens_vers_les_images: null,
    lien_vers_la_liste_des_produits: null,
    lien_vers_la_liste_des_distributeurs: null,
    lien_vers_affichette_pdf: "https://rappel.conso.gouv.fr/a",
    lien_vers_la_fiche_rappel: "https://rappel.conso.gouv.fr/b",
    ...surcharges,
  };
}

describe.skipIf(!URL_TEST)("executerIngestion (intégration)", () => {
  let pool: Pool;
  let db: Db;
  let serveur: Server;
  let urlSource: string;
  let corps: Buffer;

  function servir(fiches: unknown[]): void {
    corps = gzipSync(Buffer.from(JSON.stringify(fiches)));
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: URL_TEST });
    db = creerDb(pool);
    await migrate(db, { migrationsFolder: "src/db/migrations" });
    // Référentiel stable, non vidé entre les cas : fiche_departement en dépend.
    for (const r of REGIONS) {
      await pool.query("INSERT INTO region (code, nom, slug) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [r.code, r.nom, `r-${r.code}`]);
    }
    for (const d of DEPARTEMENTS) {
      await pool.query(
        "INSERT INTO departement (code, nom, slug, region_code) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
        [d.code, d.nom, `d-${d.code}`, d.region],
      );
    }

    serveur = createServer((_req, res) => {
      res.setHeader("Content-Encoding", "gzip");
      res.end(corps);
    });
    await new Promise<void>((r) => serveur.listen(0, r));
    const adresse = serveur.address();
    if (typeof adresse !== "object" || adresse === null) throw new Error("port indisponible");
    urlSource = `http://127.0.0.1:${adresse.port}/`;
  });

  afterAll(async () => {
    serveur.close();
    await pool.end();
  });

  beforeEach(async () => {
    await pool.query(`TRUNCATE TABLE ${TABLES_A_VIDER} RESTART IDENTITY CASCADE`);
  });

  it("crée la fiche et son premier snapshot", async () => {
    servir([ficheSource()]);
    const r = await executerIngestion({ db, pool, urlSource });

    expect(r.nbNouvelles).toBe(1);
    expect(r.nbErreurs).toBe(0);
    const { rows } = await pool.query("SELECT numero_fiche, presente_dans_source FROM fiche");
    expect(rows).toHaveLength(1);
    expect(rows[0].presente_dans_source).toBe(true);
    const snaps = await pool.query("SELECT count(*)::int AS n FROM fiche_snapshot");
    expect(snaps.rows[0].n).toBe(1);
  });

  it("est idempotent : rejouer le même fichier n'écrit aucun snapshot supplémentaire", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });
    const r = await executerIngestion({ db, pool, urlSource });

    expect(r).toMatchObject({ nbNouvelles: 0, nbModifiees: 0, nbDisparues: 0, nbReapparues: 0 });
    const snaps = await pool.query("SELECT count(*)::int AS n FROM fiche_snapshot");
    expect(snaps.rows[0].n).toBe(1);
  });

  // Piège n°4 : la correction d'une coquille sans incrément de numero_version
  // doit malgré tout produire un nouveau snapshot.
  it("détecte une correction silencieuse (même numero_version, contenu différent)", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });

    servir([ficheSource({ motif_rappel: "motif corrigé" })]);
    const r = await executerIngestion({ db, pool, urlSource });

    expect(r.nbModifiees).toBe(1);
    const snaps = await pool.query("SELECT contenu_hash FROM fiche_snapshot ORDER BY id");
    expect(snaps.rows).toHaveLength(2);
    expect(snaps.rows[0].contenu_hash).not.toBe(snaps.rows[1].contenu_hash);
  });

  // Piège n°3 : jamais de DELETE.
  it("marque une fiche disparue sans jamais la supprimer", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });

    servir([]);
    const r = await executerIngestion({ db, pool, urlSource });

    expect(r.nbDisparues).toBe(1);
    const { rows } = await pool.query("SELECT presente_dans_source, statut FROM fiche");
    expect(rows).toHaveLength(1);
    expect(rows[0].presente_dans_source).toBe(false);
    expect(rows[0].statut).toBe("inconnu");
  });

  it("compte la réapparition d'une fiche et en garde une trace datée", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });
    servir([]);
    await executerIngestion({ db, pool, urlSource });

    servir([ficheSource()]);
    const r = await executerIngestion({ db, pool, urlSource });

    expect(r.nbReapparues).toBe(1);
    const { rows } = await pool.query("SELECT presente_dans_source FROM fiche");
    expect(rows[0].presente_dans_source).toBe(true);
    const snaps = await pool.query("SELECT count(*)::int AS n FROM fiche_snapshot");
    expect(snaps.rows[0].n).toBe(2);
  });

  // Piège n°6 : une fiche invalide ne doit pas emporter le run.
  it("écarte une fiche invalide et poursuit le run", async () => {
    servir([ficheSource({ id: 1, numero_fiche: "ok-1" }), { numero_fiche: "casse", id: "pas un entier" }]);
    const r = await executerIngestion({ db, pool, urlSource });

    expect(r.nbErreurs).toBe(1);
    expect(r.nbNouvelles).toBe(1);
    const { rows } = await pool.query("SELECT statut, nb_erreurs FROM ingestion_run ORDER BY id DESC LIMIT 1");
    expect(rows[0].statut).toBe("succes");
    expect(rows[0].nb_erreurs).toBe(1);
  });

  // Le garde-fou anti-échec systémique ne doit pas se déclencher sur un
  // petit lot : un ratio n'a pas de sens à faible effectif.
  it("interrompt le run seulement au-delà d'un volume significatif d'échecs", async () => {
    const invalides = Array.from({ length: 40 }, (_, i) => ({ numero_fiche: `casse-${i}`, id: "pas un entier" }));
    servir(invalides);
    await expect(executerIngestion({ db, pool, urlSource })).rejects.toThrow(/problème systémique/);

    const { rows } = await pool.query("SELECT statut, erreur FROM ingestion_run ORDER BY id DESC LIMIT 1");
    expect(rows[0].statut).toBe("echec");
    expect(rows[0].erreur).toMatch(/problème systémique/);
  });

  it("enregistre la dérive de schéma sur le run sans échouer", async () => {
    servir([ficheSource({ champ_inedit_2027: "valeur" })]);
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query("SELECT champs_inconnus FROM ingestion_run ORDER BY id DESC LIMIT 1");
    expect(rows[0].champs_inconnus).toContain("champ_inedit_2027");
  });

  // Piège n°5 : règle critique.
  it("n'crée jamais d'entité pour une valeur inconnue et la place en triage", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });

    const marques = await pool.query("SELECT count(*)::int AS n FROM marque");
    expect(marques.rows[0].n).toBe(0);

    const { rows } = await pool.query("SELECT valeur_brute, nb_occurrences FROM triage WHERE type_axe = 'marque'");
    expect(rows).toHaveLength(1);
    expect(rows[0].valeur_brute).toBe("marque inconnue au bataillon");

    const fiches = await pool.query("SELECT marque_id FROM fiche");
    expect(fiches.rows[0].marque_id).toBeNull();
  });

  it("cumule les occurrences de triage d'un run à l'autre", async () => {
    servir([ficheSource(), ficheSource({ id: 2, numero_fiche: "2026-01-0002", rappel_guid: "guid-2" })]);
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query("SELECT nb_occurrences FROM triage WHERE type_axe = 'marque'");
    expect(rows[0].nb_occurrences).toBe(2);
  });

  // --- Chronologie des événements ---------------------------------------

  it("enregistre un événement 'creation' rattaché au snapshot initial", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query("SELECT type, snapshot_id FROM evenement_fiche");
    expect(rows).toHaveLength(1);
    expect(rows[0].type).toBe("creation");
    expect(rows[0].snapshot_id).not.toBeNull();
  });

  it("n'enregistre aucun événement pour une fiche inchangée", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });
    await executerIngestion({ db, pool, urlSource });

    // Toujours le seul événement de création : le chemin rapide ne doit
    // produire aucune transition.
    const { rows } = await pool.query("SELECT type FROM evenement_fiche");
    expect(rows.map((r) => r.type)).toEqual(["creation"]);
  });

  it("enregistre un événement 'modification' sur une correction silencieuse", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });
    servir([ficheSource({ motif_rappel: "motif corrigé" })]);
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query("SELECT type FROM evenement_fiche ORDER BY id");
    expect(rows.map((r) => r.type)).toEqual(["creation", "modification"]);
  });

  it("enregistre une 'disparition' sans snapshot, puis la séquence complète au retour", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });
    servir([]);
    await executerIngestion({ db, pool, urlSource });
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query("SELECT type, snapshot_id FROM evenement_fiche ORDER BY id");
    expect(rows.map((r) => r.type)).toEqual(["creation", "disparition", "reapparition"]);
    // Une absence n'a pas de contenu.
    expect(rows[1].snapshot_id).toBeNull();
    expect(rows[2].snapshot_id).not.toBeNull();
  });

  it("émet à la fois 'modification' et 'reapparition' quand la fiche revient modifiée", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });
    servir([]);
    await executerIngestion({ db, pool, urlSource });
    servir([ficheSource({ motif_rappel: "corrigé pendant l'absence" })]);
    const r = await executerIngestion({ db, pool, urlSource });

    expect(r.nbModifiees).toBe(1);
    expect(r.nbReapparues).toBe(1);
    const { rows } = await pool.query(
      "SELECT type FROM evenement_fiche WHERE type IN ('modification','reapparition')",
    );
    expect(new Set(rows.map((r) => r.type))).toEqual(new Set(["modification", "reapparition"]));
  });

  it("permet de retrouver les changements postérieurs à un horodatage", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });
    const coupure = new Date();

    servir([ficheSource({ motif_rappel: "après la coupure" })]);
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query("SELECT type FROM evenement_fiche WHERE survenu_a > $1", [coupure]);
    expect(rows.map((r) => r.type)).toEqual(["modification"]);
  });

  // --- Qualité de donnée -------------------------------------------------

  it("neutralise la date sentinelle 9999-12-31 sans changer le statut", async () => {
    servir([ficheSource({ date_de_fin_de_la_procedure_de_rappel: "9999-12-31" })]);
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query("SELECT date_fin_procedure, statut FROM fiche");
    expect(rows[0].date_fin_procedure).toBeNull();
    expect(rows[0].statut).toBe("en_cours");

    // Le payload brut, lui, conserve la valeur d'origine.
    const snap = await pool.query(
      "SELECT payload->>'date_de_fin_de_la_procedure_de_rappel' AS brut FROM fiche_snapshot",
    );
    expect(snap.rows[0].brut).toBe("9999-12-31");
  });

  it("extrait les produits rappelés avec le GTIN validé", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query("SELECT gtin_14, gtin_valide, lot FROM produit_rappele");
    expect(rows).toHaveLength(1);
    expect(rows[0].gtin_valide).toBe(true);
    expect(rows[0].gtin_14).toBe("03701002416628");
    expect(rows[0].lot).toBe("l001");
  });

  it("écrit les départements d'une vente locale, aucun pour une vente nationale", async () => {
    servir([
      ficheSource({ id: 1, numero_fiche: "locale", zone_geographique_de_vente: "bas-rhin (67)|haut-rhin (68)" }),
      ficheSource({ id: 2, numero_fiche: "nationale", rappel_guid: "guid-2", zone_geographique_de_vente: "france entière" }),
    ]);
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query(
      `SELECT f.numero_fiche, f.vente_france_entiere, f.zone_resolution,
              array_remove(array_agg(fd.departement_code ORDER BY fd.departement_code), NULL) AS deps
       FROM fiche f LEFT JOIN fiche_departement fd ON fd.fiche_id = f.id
       GROUP BY f.id ORDER BY f.numero_fiche`,
    );
    expect(rows).toEqual([
      { numero_fiche: "locale", vente_france_entiere: false, zone_resolution: "departements", deps: ["67", "68"] },
      { numero_fiche: "nationale", vente_france_entiere: true, zone_resolution: "france_entiere", deps: [] },
    ]);
  });

  it("envoie une zone non reconnue en triage", async () => {
    servir([ficheSource({ zone_geographique_de_vente: "thionville 57" })]);
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query("SELECT valeur_brute FROM triage WHERE type_axe = 'zone'");
    expect(rows).toEqual([{ valeur_brute: "thionville 57" }]);
  });

  it("garde un décompte exact du triage après une redérivation générale", async () => {
    servir([ficheSource({ zone_geographique_de_vente: "thionville 57" })]);
    await executerIngestion({ db, pool, urlSource });
    // Un alias sans rapport change l'empreinte : toutes les fiches sont redérivées.
    await pool.query("INSERT INTO zone_alias (valeur_brute, departement_code) VALUES ('autre lieu', '01')");
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query("SELECT nb_occurrences FROM triage WHERE valeur_brute = 'thionville 57'");
    expect(rows).toEqual([{ nb_occurrences: 1 }]);
  });

  // Sans empreinte de dérivation, un alias curé n'atteignait jamais une fiche
  // au contenu inchangé : le chemin rapide la sautait indéfiniment.
  it("redérive une fiche inchangée quand un alias est ajouté, sans snapshot ni événement", async () => {
    servir([ficheSource({ zone_geographique_de_vente: "thionville 57" })]);
    await executerIngestion({ db, pool, urlSource });

    await pool.query("INSERT INTO zone_alias (valeur_brute, departement_code) VALUES ('thionville 57', '57')");
    const r = await executerIngestion({ db, pool, urlSource });

    expect(r).toMatchObject({ nbNouvelles: 0, nbModifiees: 0, nbRederivees: 1 });
    const deps = await pool.query("SELECT departement_code FROM fiche_departement");
    expect(deps.rows).toEqual([{ departement_code: "57" }]);
    const snaps = await pool.query("SELECT count(*)::int AS n FROM fiche_snapshot");
    expect(snaps.rows[0].n).toBe(1);
    const evts = await pool.query("SELECT count(*)::int AS n FROM evenement_fiche");
    expect(evts.rows[0].n).toBe(1);

    // Une fois redérivée, la fiche reprend le chemin rapide.
    const r3 = await executerIngestion({ db, pool, urlSource });
    expect(r3.nbRederivees).toBe(0);
  });

  // Le statut dépend de la date du jour : sans cette passe, un rappel dont la
  // date de fin passait restait « en cours » tant que la fiche ne changeait pas.
  it("clôt un rappel dont la date de fin est échue, même si sa fiche est inchangée", async () => {
    servir([ficheSource()]);
    await executerIngestion({ db, pool, urlSource });
    // Simule le passage du temps : la date de fin connue est désormais révolue.
    await pool.query("UPDATE fiche SET date_fin_procedure = '2000-01-01', statut = 'en_cours'");

    const r = await executerIngestion({ db, pool, urlSource });

    expect(r.nbCloses).toBe(1);
    const { rows } = await pool.query("SELECT statut FROM fiche");
    expect(rows[0].statut).toBe("close");
    const run = await pool.query("SELECT nb_closes FROM ingestion_run ORDER BY id DESC LIMIT 1");
    expect(run.rows[0].nb_closes).toBe(1);
  });

  // Format adopté par la source en 2026 : l'ancien analyseur n'en extrayait
  // aucun GTIN (0 sur 4 054 lignes après un run complet).
  it("extrait les produits du format structuré par '$' et qualifie leur lot", async () => {
    servir([
      ficheSource({
        identification_produits: [
          "2000000286631$tous les lots$date limite de consommation$2026-12-04$",
          "3410280141671$code lot commençant par 11 323$date de durabilité minimale$2027-01-29$",
        ],
      }),
    ]);
    await executerIngestion({ db, pool, urlSource });

    const { rows } = await pool.query(
      "SELECT gtin_14, type_lot, lot_motifs, gtin_magasin FROM produit_rappele ORDER BY id",
    );
    expect(rows).toEqual([
      { gtin_14: "02000000286631", type_lot: "tous", lot_motifs: null, gtin_magasin: true },
      { gtin_14: "03410280141671", type_lot: "prefixe", lot_motifs: ["11 323"], gtin_magasin: false },
    ]);
  });
});
