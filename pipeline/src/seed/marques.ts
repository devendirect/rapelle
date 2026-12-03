import { cleMarque } from "../alias/marque.ts";

export interface LigneMarque {
  cle: string;
  nom: string;
  slug: string;
  enseigneSlug: string | null;
}

// src/seed/marques.tsv : liste curée à la main, une ligne par clé de marque
// (cle, nom, slug, enseigne si marque de distributeur). Plusieurs clés peuvent
// pointer vers le même slug (« vw » et « volkswagen »). Lignes « # » ignorées.
export function lireMarques(texte: string): LigneMarque[] {
  return texte
    .split(/\r?\n/)
    .map((ligne) => ligne.replace(/\s+#.*$/, ""))
    .filter((ligne) => ligne.trim().length > 0 && !ligne.startsWith("#"))
    .map((ligne) => {
      const [cle = "", nom = "", slug = "", enseigneSlug = ""] = ligne.split("\t").map((c) => c.trim());
      if (!cle || !nom || !slug) throw new Error(`marques.tsv : ligne incomplète « ${ligne} »`);
      return { cle: cleMarque(cle), nom, slug, enseigneSlug: enseigneSlug || null };
    });
}
