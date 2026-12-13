// Réglages lus dans l'environnement (site/.env), au démarrage du serveur.
// Tant qu'une valeur est vide, la fonction correspondante n'apparaît pas sur le site :
// pas de script Google sans identifiant, pas de bouton de don sans lien.
const lire = (cle: string): string => (import.meta.env?.[cle] ?? process.env[cle] ?? "").trim();

/** Identifiant d'éditeur AdSense, de la forme « ca-pub-1234567890123456 ». */
export const ADSENSE_CLIENT = lire("ADSENSE_CLIENT");
/** Blocs d'annonces AdSense (identifiant « data-ad-slot »), un par emplacement : voir maquettes/publicite.html. */
export const ADSENSE_SLOTS = {
  "fiche-cote": lire("ADSENSE_SLOT_FICHE_COTE"),
  "fiche-fin": lire("ADSENSE_SLOT_FICHE_FIN"),
  accueil: lire("ADSENSE_SLOT_ACCUEIL"),
  liste: lire("ADSENSE_SLOT_LISTE"),
};
export type Emplacement = keyof typeof ADSENSE_SLOTS;
/** L'emplacement affichera une annonce (éditeur et bloc renseignés). */
export const annonceActive = (e: Emplacement): boolean => ADSENSE_CLIENT !== "" && ADSENSE_SLOTS[e] !== "";
/** Identifiant de mesure Google Analytics 4, de la forme « G-XXXXXXXXXX ». */
export const GA_ID = lire("GA_ID");
/**
 * Matomo (mesure d'audience sans cookie, réglée pour l'exemption de consentement de la CNIL) :
 * adresse de l'instance, avec la barre finale (« https://stats.example.com/ »), et numéro du site.
 */
const matomoUrl = lire("MATOMO_URL");
export const MATOMO_URL = matomoUrl && !matomoUrl.endsWith("/") ? `${matomoUrl}/` : matomoUrl;
export const MATOMO_SITE_ID = lire("MATOMO_SITE_ID");
export const MATOMO_ACTIF = MATOMO_URL !== "" && /^\d+$/.test(MATOMO_SITE_ID);
/** Page de don (Ko-fi, Tipeee, PayPal…). */
export const DON_URL = lire("DON_URL");

/** Google est chargé (publicité ou mesure d'audience) : il faut le bandeau de consentement et le lien pour le rouvrir. */
export const GOOGLE_ACTIF = ADSENSE_CLIENT !== "" || GA_ID !== "";
/**
 * Qui demande le consentement :
 * - « maison » (par défaut) : le bandeau de Rappelle, pour Google Analytics seul, en attendant AdSense ;
 * - « google » : le bandeau « Confidentialité et messages » d'AdSense, une fois le site accepté et le message
 *   publié. Il couvre alors la publicité et la mesure d'audience, et le bandeau maison disparaît.
 */
export const CONSENTEMENT: "maison" | "google" = lire("CONSENTEMENT") === "google" ? "google" : "maison";
/** Le bandeau maison s'affiche (mesure d'audience configurée, bandeau de Google pas encore en place). */
export const BANDEAU_MAISON = GA_ID !== "" && CONSENTEMENT === "maison";
