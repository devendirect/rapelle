// Mise en forme des données de la source pour l'affichage. La source écrit en
// minuscules, sans espace avant les unités, avec des listes séparées par « | ».

const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MOIS_LONGS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function versDate(valeur: Date | string): Date {
  if (valeur instanceof Date) return valeur;
  // « AAAA-MM-JJ » : à midi UTC pour ne jamais changer de jour avec le fuseau.
  return /^\d{4}-\d{2}-\d{2}$/.test(valeur) ? new Date(`${valeur}T12:00:00Z`) : new Date(valeur);
}

function jourParis(d: Date): { jour: number; mois: number; annee: number } {
  const [annee, mois, jour] = d
    .toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" })
    .split("-")
    .map(Number) as [number, number, number];
  return { jour, mois: mois - 1, annee };
}

const premier = (jour: number) => (jour === 1 ? "1er" : String(jour));

/** « 27 nov. » ou « 27 nov. 2025 » si l'année n'est pas l'année en cours. */
export function dateCourte(valeur: Date | string, toujoursAnnee = false): string {
  const { jour, mois, annee } = jourParis(versDate(valeur));
  const memeAnnee = annee === jourParis(new Date()).annee;
  return `${premier(jour)} ${MOIS_COURTS[mois]}${toujoursAnnee || !memeAnnee ? ` ${annee}` : ""}`;
}

/** « 27 novembre 2026 ». */
export function dateLongue(valeur: Date | string): string {
  const { jour, mois, annee } = jourParis(versDate(valeur));
  return `${premier(jour)} ${MOIS_LONGS[mois]} ${annee}`;
}

/** « 24/09/2027 », la forme imprimée sur les emballages. */
export function dateEmballage(valeur: string): string {
  const [a, m, j] = valeur.split("-");
  return `${j}/${m}/${a}`;
}

/** « 6 h » / « 18 h 26 », heure de Paris. */
export function heure(valeur: Date | string): string {
  const [h, min] = versDate(valeur)
    .toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })
    .split(":");
  return min === "00" ? `${Number(h)} h` : `${Number(h)} h ${min}`;
}

/** Jours entre aujourd'hui (Paris) et une date « AAAA-MM-JJ » ; négatif si passée. */
export function joursAvant(valeur: string): number {
  const aujourdhui = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  return Math.round((Date.parse(`${valeur}T12:00:00Z`) - Date.parse(`${aujourdhui}T12:00:00Z`)) / 86_400_000);
}

export function nombre(n: number): string {
  return n.toLocaleString("fr-FR").replace(/\s/g, " ");
}

export function capitaliser(texte: string): string {
  const t = texte.trim();
  return t.charAt(0).toLocaleUpperCase("fr-FR") + t.slice(1);
}

/** « soupe poisson traditionnelle pf 750ml » → « Soupe poisson traditionnelle pf 750 ml ». */
export function libelleProduit(texte: string): string {
  return capitaliser(
    texte
      .replace(/\s+/g, " ")
      .replace(/(\d)\s?(g|kg|mg|ml|cl|l|cm|mm)\b/gi, (_m, n: string, u: string) => `${n} ${u.toLowerCase()}`)
      .replace(/(\d)\s?x\s?(\d)/gi, "$1 × $2"),
  );
}

/** Marque affichable : nom curé s'il existe, sinon texte de la source mis en forme. */
export function nomMarque(curee: string | null, brute: string | null): string {
  if (curee) return curee;
  if (!brute || /^(sans marque|sans|neutre|aucune?|[-/._\s]*)$/i.test(brute.trim())) return "Sans marque";
  return brute
    .trim()
    .split(" ")
    .map((mot) => (mot.length > 2 ? capitaliser(mot) : mot))
    .join(" ");
}

const CATEGORIES: Record<string, string> = {
  alimentation: "Alimentation",
  "automobiles-et-moyens-de-deplacement": "Automobiles et déplacements",
  "bebes-enfants-hors-alimentaire": "Bébés et enfants",
  "appareils-electriques-outils": "Appareils électriques et outils",
  "vetements-mode-epi": "Vêtements et équipements",
  "hygiene-beaute": "Hygiène et beauté",
  "maison-habitat": "Maison",
  "sports-loisirs": "Sports et loisirs",
  "equipements-de-communication": "Équipements de communication",
  autres: "Autres",
};

export function nomCategorie(slug: string): string {
  return CATEGORIES[slug] ?? capitaliser(slug.replace(/-/g, " "));
}

export function nomSousCategorie(nom: string): string {
  return capitaliser(nom.replace(/\s*\(.*\)$/, ""));
}

/** Identifiant de fiche dans l'adresse : « sr/03006/26 » → « sr_03006_26 ». */
export function numeroVersUrl(numero: string): string {
  return numero.replace(/\//g, "_");
}

export function urlVersNumero(segment: string): string {
  return segment.replace(/_/g, "/");
}

export function urlFiche(numero: string): string {
  return `/rappel/${numeroVersUrl(numero)}`;
}

// Consignes de la source (« ne plus consommer|rapporter le produit au point de
// vente ») réécrites en phrases. Les formulations rares restent telles quelles.
const CONSIGNES: Record<string, string> = {
  "ne plus consommer": "Ne consommez pas ce produit.",
  "ne plus utiliser le produit": "N'utilisez plus ce produit.",
  "ne plus utiliser": "N'utilisez plus ce produit.",
  "rapporter le produit au point de vente": "Rapportez-le au magasin.",
  "contacter le point de vente": "Contactez le magasin.",
  "contacter le service consommateur": "Contactez le service consommateurs.",
  "detruire le produit": "Jetez-le.",
  "détruire le produit": "Jetez-le.",
  "mettre le produit en quarantaine": "Isolez-le en attendant.",
  "ne pas utiliser le produit": "N'utilisez pas ce produit.",
};

export function consignes(texte: string | null): string[] {
  if (!texte) return [];
  let phrases = [
    ...new Set(
      texte
        .split("|")
        .map((c) => c.trim().toLowerCase())
        .filter(Boolean)
        .map((c) => CONSIGNES[c] ?? `${capitaliser(c)}.`),
    ),
  ];
  // « Ne plus consommer » et « ne plus utiliser » vont ensemble : une seule consigne.
  const consommer = "Ne consommez pas ce produit.";
  const utiliser = "N'utilisez plus ce produit.";
  if (phrases.includes(consommer) && phrases.includes(utiliser)) {
    phrases = phrases.filter((p) => p !== utiliser).map((p) => (p === consommer ? "Ne consommez pas et n'utilisez plus ce produit." : p));
  }
  return phrases;
}

/** Première phrase d'un texte, coupée proprement au-delà de `max` caractères. */
export function premierePhrase(texte: string, max = 140): string {
  const phrase = capitaliser(texte.split(/(?<=[.!?])\s+/)[0] ?? texte).replace(/[.!?]$/, "");
  return phrase.length <= max ? phrase : `${phrase.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

export function compensations(texte: string | null): string[] {
  if (!texte) return [];
  const libelles: Record<string, string> = { remboursement: "remboursement", echange: "échange", "échange": "échange" };
  return texte
    .split("|")
    .map((c) => c.trim().toLowerCase())
    .filter((c) => c && !c.startsWith("autre"))
    .map((c) => libelles[c] ?? c);
}

/** Numéro de téléphone lisible et lien tel:. */
export function telephone(brut: string | null): { affiche: string; lien: string } | null {
  if (!brut) return null;
  const chiffres = brut.replace(/[^\d+]/g, "");
  if (chiffres.length < 6) return null;
  let affiche = brut.trim();
  if (/^0\d{9}$/.test(chiffres)) affiche = chiffres.replace(/(\d{2})(?=\d)/g, "$1 ");
  else if (/^00800\d{8}$/.test(chiffres)) affiche = `00 800 ${chiffres.slice(5, 9)} ${chiffres.slice(9)}`;
  else if (/^0800\d{6}$/.test(chiffres)) affiche = `0 800 ${chiffres.slice(4, 7)} ${chiffres.slice(7)}`;
  return { affiche, lien: `tel:${chiffres}` };
}

/** Texte libre de la source, découpé en paragraphes (« ¤ ») et en phrases capitalisées. */
export function paragraphes(texte: string | null): string[] {
  if (!texte) return [];
  return texte
    .split("¤")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => p.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_m, debut: string, l: string) => debut + l.toLocaleUpperCase("fr-FR")));
}

const ZONES: Record<string, string> = {
  france_entiere: "Partout en France",
  liste_jointe: "Voir la liste des magasins",
  absente: "Zone non précisée",
  non_resolue: "Zone non précisée",
};

export function libelleZone(resolution: string, departements: string[], region: string | null = null): string {
  if (resolution === "departements" || resolution === "partielle") {
    if (departements.length === 0) return "Zone non précisée";
    if (region) return region;
    if (departements.length <= 2) return departements.join(", ");
    return `${departements.length} départements`;
  }
  return ZONES[resolution] ?? "Zone non précisée";
}
