import { gunzipSync } from "node:zlib";
import { detecterDerive, rappelConsoFicheSchema, type DeriveSchema, type RappelConsoFiche } from "./schema";

const SIGNATURE_GZIP = Buffer.from([0x1f, 0x8b]);

// Le fichier source est servi gzip mais certains clients HTTP (dont fetch/undici
// selon la présence de l'en-tête Content-Encoding côté serveur) ne le
// décompressent pas toujours automatiquement — on vérifie la signature et on
// décompresse nous-mêmes si besoin, plutôt que de dépendre de ce comportement.
export async function telechargerFichierSource(url: string): Promise<Buffer> {
  const reponse = await fetch(url);
  if (!reponse.ok) {
    throw new Error(`Échec du téléchargement du fichier source (${reponse.status} ${reponse.statusText})`);
  }
  const brut = Buffer.from(await reponse.arrayBuffer());
  if (brut.subarray(0, 2).equals(SIGNATURE_GZIP)) {
    return gunzipSync(brut);
  }
  return brut;
}

export interface ResultatAnalyseFiche {
  payload: Record<string, unknown>;
  fiche: RappelConsoFiche | null;
  derive: DeriveSchema;
  erreur?: string | undefined;
}

// Analyse tolérante : le payload brut est toujours retourné (destiné à
// fiche_snapshot.payload), indépendamment du succès de la validation Zod.
export function analyserFichesSource(donnees: unknown): ResultatAnalyseFiche[] {
  if (!Array.isArray(donnees)) {
    throw new Error("Le fichier source n'est pas un tableau JSON");
  }
  return donnees.map((entree) => {
    const payload = entree as Record<string, unknown>;
    const derive = detecterDerive(payload);
    const resultat = rappelConsoFicheSchema.safeParse(payload);
    return {
      payload,
      fiche: resultat.success ? resultat.data : null,
      derive,
      erreur: resultat.success ? undefined : resultat.error.message,
    };
  });
}
