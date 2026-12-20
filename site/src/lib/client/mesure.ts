// Mesure d'audience Matomo côté navigateur (sans cookie, voir Base.astro).
// Chaque fonction ne fait rien si Matomo n'est pas chargé : site sans Matomo configuré,
// ou visiteur qui a refusé d'être compté (page Confidentialité).
// Jamais de code-barres ni de donnée sur la personne dans un événement : seulement des catégories.

type Paq = unknown[][];
const paq = (): Paq | undefined => (window as unknown as { _paq?: Paq })._paq;

/** Clé du refus d'être compté par Matomo, lue aussi par le script de Base.astro. */
export const CLE_REFUS_MATOMO = "rappelle.matomo-refus";

/** Événement Matomo : catégorie (« Scanner »), action (« caméra »), nom facultatif (« rappelé »). */
export function evenement(categorie: string, action: string, nom?: string): void {
  paq()?.push(nom ? ["trackEvent", categorie, action, nom] : ["trackEvent", categorie, action]);
}

/**
 * Page vue après un changement d'adresse sans rechargement. Une recherche est comptée comme
 * recherche interne (mot cherché et nombre de résultats), ce qui alimente le rapport
 * « Recherches sans résultat » de Matomo.
 */
export function pageVue(recherche?: { mot: string; resultats: number; corrigee: boolean }): void {
  const p = paq();
  if (!p) return;
  p.push(["setCustomUrl", location.href]);
  p.push(["setDocumentTitle", document.title]);
  if (recherche) p.push(["trackSiteSearch", recherche.mot, recherche.corrigee ? "corrigée" : false, recherche.resultats]);
  else p.push(["trackPageView"]);
}

/** Le visiteur a refusé d'être compté par Matomo sur cet appareil. */
export function refusMatomo(): boolean {
  try {
    return localStorage.getItem(CLE_REFUS_MATOMO) === "1";
  } catch {
    return false;
  }
}

/** Enregistre le choix ; renvoie false si le stockage est impossible (navigation privée stricte). */
export function choisirRefusMatomo(refus: boolean): boolean {
  try {
    if (refus) localStorage.setItem(CLE_REFUS_MATOMO, "1");
    else localStorage.removeItem(CLE_REFUS_MATOMO);
    return true;
  } catch {
    return false;
  }
}
