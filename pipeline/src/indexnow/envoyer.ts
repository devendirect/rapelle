import { sql } from "drizzle-orm";
import type { Db } from "../db/client.ts";

// IndexNow : signale à Bing (et aux autres moteurs participants : Yandex, Seznam, Naver…)
// les fiches nouvelles ou modifiées pendant l'ingestion, pour qu'elles soient explorées
// le jour même. Google n'y participe pas : il passe par le plan du site.
// Sans INDEXNOW_KEY (poste local), rien n'est envoyé.

const API = "https://api.indexnow.org/indexnow";
const MAX_ADRESSES = 10_000;

/** Même règle que urlFiche du site : « sr/03006/26 » → « /rappel/sr_03006_26 ». */
export function cheminFiche(numero: string): string {
  return `/rappel/${numero.replace(/\//g, "_")}`;
}

/** Adresses à signaler : les fiches, plus l'accueil et la liste quand il y a du nouveau. */
export function adressesIndexNow(numeros: string[], site: string): string[] {
  if (numeros.length === 0) return [];
  const base = new URL(site);
  const chemins = ["/", "/rappels", ...new Set(numeros.map(cheminFiche))];
  return chemins.slice(0, MAX_ADRESSES).map((c) => new URL(c, base).href);
}

/** Clé IndexNow valide : 8 à 128 caractères parmi a-z, A-Z, 0-9 et « - ». */
export function cleValide(cle: string): boolean {
  return /^[a-zA-Z0-9-]{8,128}$/.test(cle);
}

/** Fiches créées ou modifiées pendant ce run (un instantané par changement) et toujours publiées. */
async function fichesDuRun(db: Db, runId: number): Promise<string[]> {
  const r = await db.execute<{ numero: string }>(sql`
    SELECT DISTINCT f.numero_fiche AS numero
    FROM fiche_snapshot s JOIN fiche f ON f.id = s.fiche_id
    WHERE s.ingestion_run_id = ${runId} AND f.presente_dans_source`);
  return r.rows.map((l) => l.numero);
}

export async function signalerIndexNow(db: Db, runId: number, cle: string, site: string): Promise<void> {
  if (!cle) return;
  if (!cleValide(cle)) {
    console.warn("[indexnow] INDEXNOW_KEY invalide : rien n'est envoyé.");
    return;
  }
  const adresses = adressesIndexNow(await fichesDuRun(db, runId), site);
  if (adresses.length === 0) {
    console.log("[indexnow] aucune fiche nouvelle ou modifiée : rien à envoyer.");
    return;
  }
  const hote = new URL(site).host;
  try {
    const rep = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: hote, key: cle, keyLocation: new URL(`/${cle}.txt`, site).href, urlList: adresses }),
      signal: AbortSignal.timeout(30_000),
    });
    // 200 ou 202 : reçu. 429 : trop d'envois, on attend la prochaine ingestion (pas de nouvel essai).
    console.log(`[indexnow] ${adresses.length} adresses envoyées, réponse ${rep.status}`);
  } catch (erreur) {
    // Un échec d'IndexNow ne doit jamais faire échouer l'ingestion.
    console.warn("[indexnow] envoi impossible :", erreur instanceof Error ? erreur.message : erreur);
  }
}
