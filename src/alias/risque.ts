import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { risqueAlias } from "../db/schema";
import { enregistrerTriage, normaliserValeur } from "./engine";

// `risques_encourus` contient des parenthèses avec virgules internes — cas
// réel : "corps étrangers inertes (verre, métal, plastique, papier,
// textile…)". Un split naïf sur ',' produit des faux tokens (ex.
// "textile…)"). On ne split donc que sur les virgules situées hors
// parenthèses (profondeur 0).
export function tokeniserRisques(texte: string): string[] {
  const tokens: string[] = [];
  let courant = "";
  let profondeur = 0;

  for (const caractere of texte) {
    if (caractere === "(") profondeur++;
    else if (caractere === ")") profondeur = Math.max(0, profondeur - 1);

    if (caractere === "," && profondeur === 0) {
      tokens.push(courant);
      courant = "";
    } else {
      courant += caractere;
    }
  }
  if (courant.length > 0) tokens.push(courant);

  return tokens.map(normaliserValeur).filter((token) => token.length > 0);
}

// Résout chaque risque mentionné vers un risque_id connu. Les valeurs sans
// alias partent en triage (jamais de création automatique) et sont
// simplement absentes du résultat.
export async function resoudreRisques(db: Db, texteBrut: string | null): Promise<number[]> {
  if (!texteBrut) return [];

  const ids: number[] = [];
  for (const token of tokeniserRisques(texteBrut)) {
    const [alias] = await db
      .select({ risqueId: risqueAlias.risqueId })
      .from(risqueAlias)
      .where(eq(risqueAlias.valeurBrute, token))
      .limit(1);
    if (alias) {
      ids.push(alias.risqueId);
    } else {
      await enregistrerTriage(db, "risque", token);
    }
  }
  return ids;
}
