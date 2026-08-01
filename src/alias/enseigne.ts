import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { enseigneAlias } from "../db/schema";
import { enregistrerTriage, normaliserValeur } from "./engine";

// `distributeurs` contient des séparateurs irréguliers au-delà de la
// virgule — cas réel : "- auchan, carrefour, systeme u ¤- détaillants".
// Un split naïf sur ',' casse ce cas ; on découpe aussi sur '¤' et les
// retours ligne, puis on nettoie les puces ('-', '•') en tête/fin de token.
export function tokeniserDistributeurs(texte: string): string[] {
  return texte
    .split(/[,\n¤]+/)
    .map((token) => token.replace(/^[\s\-•]+/, "").replace(/[\s\-•]+$/, ""))
    .map(normaliserValeur)
    .filter((token) => token.length > 0);
}

// Résout chaque enseigne mentionnée vers un enseigne_id connu. Les valeurs
// sans alias partent en triage (jamais de création automatique) et sont
// simplement absentes du résultat.
export async function resoudreEnseignes(db: Db, texteBrut: string | null): Promise<number[]> {
  if (!texteBrut) return [];

  const ids: number[] = [];
  for (const token of tokeniserDistributeurs(texteBrut)) {
    const [alias] = await db
      .select({ enseigneId: enseigneAlias.enseigneId })
      .from(enseigneAlias)
      .where(eq(enseigneAlias.valeurBrute, token))
      .limit(1);
    if (alias) {
      ids.push(alias.enseigneId);
    } else {
      await enregistrerTriage(db, "enseigne", token);
    }
  }
  return ids;
}
