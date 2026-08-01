import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { marqueAlias } from "../db/schema";
import { enregistrerTriage, normaliserValeur } from "./engine";

// "sans marque" est une valeur sentinelle explicite (1 619 fiches sur le
// fichier réel) : ni une marque inconnue à trier, ni une marque à créer —
// elle résout simplement en absence de marque.
const VALEURS_EXCLUES = new Set(["sans marque"]);

export async function resoudreMarque(db: Db, valeurBrute: string | null): Promise<number | null> {
  if (!valeurBrute) return null;
  const normalisee = normaliserValeur(valeurBrute);
  if (normalisee.length === 0 || VALEURS_EXCLUES.has(normalisee)) return null;

  const [alias] = await db
    .select({ marqueId: marqueAlias.marqueId })
    .from(marqueAlias)
    .where(eq(marqueAlias.valeurBrute, normalisee))
    .limit(1);
  if (alias) return alias.marqueId;

  await enregistrerTriage(db, "marque", normalisee);
  return null;
}
