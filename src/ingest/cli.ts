import { loadEnv } from "../config/env";
import { createDb } from "../db/client";
import { executerIngestion } from "./run";

// Point d'entrée invoqué par rappelconso-pipeline.service (systemd). Le
// process est court (une exécution = un run), donc process.exit() en fin
// de script pour ne pas dépendre de la fermeture propre du pool pg.
async function main(): Promise<void> {
  const env = loadEnv();
  const db = createDb(env);

  const resultat = await executerIngestion({ db, urlSource: env.RAPPELCONSO_SOURCE_URL });

  console.log(
    `[ingestion] run #${resultat.runId} terminé — nouvelles: ${resultat.nbNouvelles}, modifiées: ${resultat.nbModifiees}, disparues: ${resultat.nbDisparues}`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((erreur: unknown) => {
    console.error("[ingestion] échec :", erreur);
    process.exit(1);
  });
