// Lecture CSV minimale (RFC 4180) : champs entre guillemets, guillemets
// doublés, retours à la ligne dans un champ. Renvoie une ligne par objet,
// indexée par l'en-tête.
export function lireCsv(texte: string, separateur = ","): Record<string, string>[] {
  const lignes: string[][] = [];
  let champ = "";
  let ligne: string[] = [];
  let guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i]!;
    if (guillemets) {
      if (c === '"') {
        if (texte[i + 1] === '"') {
          champ += '"';
          i++;
        } else guillemets = false;
      } else champ += c;
    } else if (c === '"') guillemets = true;
    else if (c === separateur) {
      ligne.push(champ);
      champ = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      ligne.push(champ);
      lignes.push(ligne);
      ligne = [];
      champ = "";
    } else champ += c;
  }
  if (champ !== "" || ligne.length > 0) {
    ligne.push(champ);
    lignes.push(ligne);
  }
  const [entete, ...corps] = lignes;
  if (!entete) return [];
  const cles = entete.map((c) => c.replace(/^﻿/, "").trim());
  return corps.filter((l) => l.length > 1).map((l) => Object.fromEntries(cles.map((k, j) => [k, l[j] ?? ""])));
}
