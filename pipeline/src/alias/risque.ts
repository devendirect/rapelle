import { noterTriage, normaliserValeur, type MoteurAlias } from "./engine.ts";

// `risques_encourus` combine deux séparateurs — la virgule et la barre
// verticale ("blessures|incendie", 111 occurrences) — et contient par
// ailleurs des parenthèses à virgules internes : "corps étrangers inertes
// (verre, métal, plastique, papier, textile…)". On découpe donc sur ',' et
// '|', mais uniquement hors parenthèses (profondeur 0), faute de quoi un
// split naïf produirait des faux tokens comme "textile…)".
//
// Mesuré sur le fichier réel : prendre '|' en compte fait passer de 320 à 74
// valeurs distinctes, et la couverture des 35 premiers alias de 91,6 % à
// 96,4 %.
const SEPARATEURS_RISQUE = new Set([",", "|"]);

export function tokeniserRisques(texte: string): string[] {
  const tokens: string[] = [];
  let courant = "";
  let profondeur = 0;

  for (const caractere of texte) {
    if (caractere === "(") profondeur++;
    else if (caractere === ")") profondeur = Math.max(0, profondeur - 1);

    if (SEPARATEURS_RISQUE.has(caractere) && profondeur === 0) {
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
export function resoudreRisques(moteur: MoteurAlias, texteBrut: string | null): number[] {
  if (!texteBrut) return [];

  const ids = new Set<number>();
  for (const token of tokeniserRisques(texteBrut)) {
    const risqueId = moteur.risques.get(token);
    if (risqueId !== undefined) ids.add(risqueId);
    else noterTriage(moteur, "risque", token);
  }
  return [...ids];
}
