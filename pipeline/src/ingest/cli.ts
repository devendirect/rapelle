import { chargerFichierEnv, loadEnv } from "../config/env";
import { creerDb, creerPool } from "../db/client";
import { executerIngestion } from "./run";

// Point d'entrée invoqué par rappelconso-pipeline.service (systemd). Le
// process est court (une exécution = un run), donc process.exit() en fin
// de script pour ne pas dépendre de la fermeture propre du pool pg.
async function main(): Promise<void> {
  chargerFichierEnv();
  const env = loadEnv();
  const pool = creerPool(env);
  const db = creerDb(pool);

  const r = await executerIngestion({ db, pool, urlSource: env.RAPPELCONSO_SOURCE_URL });

  console.log(
    `[ingestion] run #${r.runId} terminé — nouvelles: ${r.nbNouvelles}, modifiées: ${r.nbModifiees}, ` +
      `disparues: ${r.nbDisparues}, réapparues: ${r.nbReapparues}, erreurs: ${r.nbErreurs}`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((erreur: unknown) => {
    console.error("[ingestion] échec :", erreur);
    process.exit(1);
  });
